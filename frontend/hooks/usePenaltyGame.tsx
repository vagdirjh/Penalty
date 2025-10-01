"use client";

import { ethers } from "ethers";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FhevmInstance } from "@/fhevm/fhevmTypes";
import { FhevmDecryptionSignature } from "@/fhevm/FhevmDecryptionSignature";
import { GenericStringStorage } from "@/fhevm/GenericStringStorage";

import { PenaltyGameAddresses } from "@/abi/PenaltyGameAddresses";
import { PenaltyGameABI } from "@/abi/PenaltyGameABI";

export type ClearValueType = {
  handle: string;
  clear: string | bigint | boolean;
};

type PenaltyGameInfoType = {
  abi: typeof PenaltyGameABI.abi;
  address?: `0x${string}`;
  chainId?: number;
  chainName?: string;
};

function getPenaltyGameByChainId(chainId: number | undefined): PenaltyGameInfoType {
  if (!chainId) {
    return { abi: PenaltyGameABI.abi };
  }
  const entry = PenaltyGameAddresses[chainId.toString() as keyof typeof PenaltyGameAddresses];
  if (!("address" in entry) || entry.address === ethers.ZeroAddress) {
    return { abi: PenaltyGameABI.abi, chainId };
  }
  return {
    address: entry?.address as `0x${string}` | undefined,
    chainId: entry?.chainId ?? chainId,
    chainName: entry?.chainName,
    abi: PenaltyGameABI.abi,
  };
}

export const usePenaltyGame = (parameters: {
  instance: FhevmInstance | undefined;
  fhevmDecryptionSignatureStorage: GenericStringStorage;
  eip1193Provider: ethers.Eip1193Provider | undefined;
  chainId: number | undefined;
  ethersSigner: ethers.JsonRpcSigner | undefined;
  ethersReadonlyProvider: ethers.ContractRunner | undefined;
  sameChain: React.RefObject<(chainId: number | undefined) => boolean>;
  sameSigner: React.RefObject<(ethersSigner: ethers.JsonRpcSigner | undefined) => boolean>;
}) => {
  const {
    instance,
    fhevmDecryptionSignatureStorage,
    chainId,
    ethersSigner,
    ethersReadonlyProvider,
    sameChain,
    sameSigner,
  } = parameters;

  const [lastScoreHandle, setLastScoreHandle] = useState<string | undefined>(undefined);
  const [bestScoreHandle, setBestScoreHandle] = useState<string | undefined>(undefined);
  const [globalBestScoreHandle, setGlobalBestScoreHandle] = useState<string | undefined>(undefined);

  const [clearLastScore, setClearLastScore] = useState<ClearValueType | undefined>(undefined);
  const [clearBestScore, setClearBestScore] = useState<ClearValueType | undefined>(undefined);
  const [clearGlobalBestScore, setClearGlobalBestScore] = useState<ClearValueType | undefined>(undefined);

  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [isDecrypting, setIsDecrypting] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [message, setMessage] = useState<string>("");

  const penaltyGameRef = useRef<PenaltyGameInfoType | undefined>(undefined);
  const isRefreshingRef = useRef<boolean>(isRefreshing);
  const isDecryptingRef = useRef<boolean>(isDecrypting);
  const isSubmittingRef = useRef<boolean>(isSubmitting);

  const penaltyGame = useMemo(() => {
    const c = getPenaltyGameByChainId(chainId);
    penaltyGameRef.current = c;
    if (chainId !== undefined && !c.address) {
      setMessage("PenaltyGame is not deployed on this network.");
    } else {
      setMessage("");
    }
    return c;
  }, [chainId]);

  const isDeployed = useMemo(() => {
    if (!penaltyGame) return undefined;
    return Boolean(penaltyGame.address) && penaltyGame.address !== ethers.ZeroAddress;
  }, [penaltyGame]);

  const canGet = useMemo(() => {
    return penaltyGame.address && (ethersReadonlyProvider || ethersSigner) && !isRefreshing;
  }, [penaltyGame.address, ethersReadonlyProvider, ethersSigner, isRefreshing]);

  const refreshHandles = useCallback(() => {
    if (isRefreshingRef.current) return;
    if (!penaltyGameRef.current?.address || !ethersReadonlyProvider) {
      setLastScoreHandle(undefined);
      setBestScoreHandle(undefined);
      setGlobalBestScoreHandle(undefined);
      return;
    }
    isRefreshingRef.current = true;
    setIsRefreshing(true);
    const addr = penaltyGameRef.current.address;
    const runner = (ethersSigner ?? ethersReadonlyProvider) as ethers.ContractRunner;
    const contract = new ethers.Contract(addr!, penaltyGameRef.current.abi, runner);
    const fetchLast = async () => {
      if (ethersSigner) return (contract as any).getLastScore();
      const maybe = (contract as any).getLastScoreOf;
      const addrParam = (ethersSigner as any)?.address as string | undefined;
      if (typeof maybe === "function" && addrParam) return maybe(addrParam);
      return (contract as any).getLastScore();
    };
    const fetchBest = async () => {
      if (ethersSigner) return (contract as any).getBestScore();
      const maybe = (contract as any).getBestScoreOf;
      const addrParam = (ethersSigner as any)?.address as string | undefined;
      if (typeof maybe === "function" && addrParam) return maybe(addrParam);
      return (contract as any).getBestScore();
    };
    Promise.all([fetchLast(), fetchBest(), (contract as any).getGlobalBestScore()])
      .then(([last, best, globalBest]) => {
        setLastScoreHandle(last);
        setBestScoreHandle(best);
        setGlobalBestScoreHandle(globalBest);
      })
      .catch((e: any) => setMessage(`Refresh failed: ${e}`))
      .finally(() => {
        isRefreshingRef.current = false;
        setIsRefreshing(false);
      });
  }, [ethersReadonlyProvider]);

  useEffect(() => {
    refreshHandles();
  }, [refreshHandles]);

  const canDecrypt = useMemo(() => {
    return (
      penaltyGame.address &&
      instance &&
      ethersSigner &&
      !isRefreshing &&
      !isDecrypting &&
      (lastScoreHandle || bestScoreHandle || globalBestScoreHandle)
    );
  }, [penaltyGame.address, instance, ethersSigner, isRefreshing, isDecrypting, lastScoreHandle, bestScoreHandle, globalBestScoreHandle]);

  const decryptAll = useCallback(() => {
    if (isRefreshingRef.current || isDecryptingRef.current) return;
    if (!penaltyGame.address || !instance || !ethersSigner) return;

    // Only decrypt self last/best always. Global only if contract address equals connected user (rare).
    const handles: string[] = [lastScoreHandle, bestScoreHandle].filter(Boolean) as string[];
    const allowGlobal = penaltyGame.address?.toLowerCase() === (ethersSigner.address?.toLowerCase?.() ?? ethersSigner.address);
    if (allowGlobal && globalBestScoreHandle) handles.push(globalBestScoreHandle);
    if (handles.length === 0) return;

    const thisChainId = chainId;
    const thisAddress = penaltyGame.address;
    const thisSigner = ethersSigner;

    isDecryptingRef.current = true;
    setIsDecrypting(true);
    setMessage("Start decrypt");

    const run = async () => {
      const isStale = () =>
        thisAddress !== penaltyGameRef.current?.address ||
        !sameChain.current(thisChainId) ||
        !sameSigner.current(thisSigner);
      try {
        const sig = await FhevmDecryptionSignature.loadOrSign(
          instance,
          [thisAddress as `0x${string}`],
          thisSigner,
          fhevmDecryptionSignatureStorage
        );
        if (!sig) {
          setMessage("Unable to build FHEVM decryption signature");
          return;
        }
        if (isStale()) return;
        const pairs = handles.map((h) => ({ handle: h, contractAddress: thisAddress }));
        const res = await instance.userDecrypt(
          pairs,
          sig.privateKey,
          sig.publicKey,
          sig.signature,
          sig.contractAddresses,
          sig.userAddress,
          sig.startTimestamp,
          sig.durationDays
        );
        if (isStale()) return;
        if (lastScoreHandle) setClearLastScore({ handle: lastScoreHandle, clear: res[lastScoreHandle] });
        if (bestScoreHandle) setClearBestScore({ handle: bestScoreHandle, clear: res[bestScoreHandle] });
        if (globalBestScoreHandle) setClearGlobalBestScore({ handle: globalBestScoreHandle, clear: res[globalBestScoreHandle] });
        setMessage("Decrypt completed");
      } finally {
        isDecryptingRef.current = false;
        setIsDecrypting(false);
      }
    };
    run();
  }, [fhevmDecryptionSignatureStorage, ethersSigner, penaltyGame.address, instance, chainId, sameChain, sameSigner, lastScoreHandle, bestScoreHandle, globalBestScoreHandle]);

  const canSubmit = useMemo(() => {
    return penaltyGame.address && instance && ethersSigner && !isRefreshing && !isSubmitting;
  }, [penaltyGame.address, instance, ethersSigner, isRefreshing, isSubmitting]);

  const submitGame = useCallback((shots: number[]) => {
    if (isRefreshingRef.current || isSubmittingRef.current) return;
    if (!penaltyGame.address || !instance || !ethersSigner) return;
    if (shots.length === 0) return;

    const addr = penaltyGame.address;
    const signer = ethersSigner;
    const contract = new ethers.Contract(addr!, penaltyGame.abi, signer);

    isSubmittingRef.current = true;
    setIsSubmitting(true);
    setMessage("Start submit game...");

    const run = async () => {
      try {
        await new Promise((r) => setTimeout(r, 100));
        const input = instance.createEncryptedInput(addr!, signer.address);
        for (let i = 0; i < shots.length; i++) {
          input.add8(shots[i]);
        }
        const enc = await input.encrypt();
        const shotHandles = enc.handles;
        const tx = await contract.submitGame(shotHandles, enc.inputProof);
        const receipt = await tx.wait();
        setMessage(`Submit completed status=${receipt?.status}`);
        refreshHandles();
      } catch (e) {
        setMessage(`Submit failed: ${e}`);
      } finally {
        isSubmittingRef.current = false;
        setIsSubmitting(false);
      }
    };
    run();
  }, [penaltyGame.address, instance, ethersSigner, refreshHandles]);

  return {
    contractAddress: penaltyGame.address,
    canGet,
    canDecrypt,
    canSubmit,
    refreshHandles,
    decryptAll,
    submitGame,
    isDecrypting,
    isRefreshing,
    isSubmitting,
    lastScoreHandle,
    bestScoreHandle,
    globalBestScoreHandle,
    clearLastScore: clearLastScore?.clear,
    clearBestScore: clearBestScore?.clear,
    clearGlobalBestScore: clearGlobalBestScore?.clear,
    isDeployed,
    message,
  };
};
