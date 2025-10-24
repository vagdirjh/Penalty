"use client";

import { useFhevm } from "@/fhevm/useFhevm";
import { useInMemoryStorage } from "@/hooks/useInMemoryStorage";
import { useMetaMaskEthersSigner } from "@/hooks/metamask/useMetaMaskEthersSigner";
import { usePenaltyGame } from "@/hooks/usePenaltyGame";
import { useMemo, useState, useEffect } from "react";
import PenaltyField from "@/components/PenaltyField";

export default function Page() {
  const { storage: fhevmDecryptionSignatureStorage } = useInMemoryStorage();
  const {
    provider,
    chainId,
    accounts,
    isConnected,
    connect,
    ethersSigner,
    ethersReadonlyProvider,
    sameChain,
    sameSigner,
    initialMockChains,
  } = useMetaMaskEthersSigner();

  const { instance: fhevmInstance, status: fhevmStatus, error: fhevmError } = useFhevm({
    provider,
    chainId,
    initialMockChains,
    enabled: true,
  });

  const game = usePenaltyGame({
    instance: fhevmInstance,
    fhevmDecryptionSignatureStorage,
    eip1193Provider: provider,
    chainId,
    ethersSigner,
    ethersReadonlyProvider,
    sameChain,
    sameSigner,
  });

  const [shots, setShots] = useState<number[]>([]);
  const [roundCount, setRoundCount] = useState<number>(3);
  const [isAnimating, setIsAnimating] = useState(false);
  const [currentShotIndex, setCurrentShotIndex] = useState<number>(0);
  const [goaliePositions, setGoaliePositions] = useState<number[]>([]);
  const [results, setResults] = useState<boolean[]>([]); // true = goal, false = saved
  const [totalScore, setTotalScore] = useState<number | null>(null);

  const canPlay = useMemo(() => isConnected && (game.isDeployed !== false || chainId === undefined), [isConnected, game.isDeployed, chainId]);
  
  const allShotsCompleted = shots.length === roundCount && results.length === roundCount;
  const canShoot = !isAnimating && shots.length < roundCount;

  // Generate goalie positions when round count changes
  const reset = () => {
    setShots([]);
    setIsAnimating(false);
    setCurrentShotIndex(0);
    setResults([]);
    setTotalScore(null);
    // Pre-generate random goalie positions for all rounds
    setGoaliePositions(Array.from({ length: roundCount }, () => Math.floor(Math.random() * 3)));
  };

  // Initialize goalie positions on mount and when roundCount changes
  useEffect(() => {
    if (goaliePositions.length !== roundCount) {
      setGoaliePositions(Array.from({ length: roundCount }, () => Math.floor(Math.random() * 3)));
    }
  }, [roundCount, goaliePositions.length]);

  const handleShoot = (dir: number) => {
    if (!canShoot) return;
    
    // Add shot and start animation
    setShots((prev) => [...prev, dir]);
    setCurrentShotIndex(shots.length);
    setIsAnimating(true);
  };

  const handleAnimationComplete = () => {
    setIsAnimating(false);
    
    // Use the current shot index to get the correct shot
    setResults((prevResults) => {
      const shotDirection = shots[currentShotIndex];
      const goalieDir = goaliePositions[currentShotIndex] ?? 1;
      const isGoal = shotDirection !== goalieDir;
      
      const newResults = [...prevResults, isGoal];
      
      // Calculate total score after all shots
      if (newResults.length === roundCount) {
        const score = newResults.filter(r => r === true).length;
        setTotalScore(score);
      }
      
      return newResults;
    });
  };

  const handleSubmit = () => {
    game.submitGame(shots);
  };

  const handleDecrypt = () => {
    game.decryptAll();
  };

  return (
    <div className="min-h-screen p-4 md:p-8 pb-20">
      {/* Header */}
      <header className="text-center mb-8 animate-slideInUp">
        <h1 className="text-5xl md:text-6xl font-bold text-white mb-3 drop-shadow-lg">
          ⚽ PenaltyChain
        </h1>
        <p className="text-xl text-white/90 mb-6">FHEVM Encrypted Penalty Shootout Game</p>

      {!isConnected ? (
          <button 
            className="px-8 py-3 bg-white text-purple-600 rounded-full font-bold text-lg shadow-xl hover:shadow-2xl"
            onClick={connect}
          >
            🔗 Connect MetaMask
          </button>
        ) : (
          <div className="glass-effect inline-block px-6 py-3 rounded-full text-white text-sm">
            <span className="font-semibold">Connected:</span> {accounts && accounts.length > 0 ? `${accounts[0].slice(0, 6)}...${accounts[0].slice(-4)}` : "-"}
          </div>
        )}
      </header>

      {/* Connection Info */}
      {isConnected && (
        <div className="max-w-4xl mx-auto mb-6 glass-effect rounded-2xl p-4 text-white text-sm animate-fadeIn">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <div className="text-white/60 text-xs">Chain ID</div>
              <div className="font-semibold">{String(chainId)}</div>
            </div>
            <div>
              <div className="text-white/60 text-xs">FHEVM Status</div>
              <div className="font-semibold">{fhevmInstance ? "✅ Ready" : fhevmStatus}</div>
            </div>
            <div className="col-span-2">
              <div className="text-white/60 text-xs">Contract Address</div>
              <div className="font-semibold truncate">{game.contractAddress || "❌ Not found"}</div>
            </div>
          </div>
          {fhevmError && (
            <div className="mt-3 text-red-300 text-xs">⚠️ Error: {fhevmError.message}</div>
          )}
      </div>
      )}

      {canPlay ? (
        <div className="max-w-7xl mx-auto space-y-8">
          {/* Penalty Field Animation */}
          <div className="glass-effect rounded-3xl p-6 card-hover animate-slideInUp" style={{ animationDelay: '0.1s' }}>
            <PenaltyField 
              shots={shots}
              currentShotIndex={currentShotIndex}
              isAnimating={isAnimating}
              onAnimationComplete={handleAnimationComplete}
              goaliePosition={goaliePositions[currentShotIndex] ?? 1}
              results={results}
            />
          </div>

          {/* Game Controls */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Shot Selection */}
            <div className="glass-effect rounded-3xl p-6 card-hover animate-slideInUp" style={{ animationDelay: '0.2s' }}>
              <h2 className="text-2xl font-bold text-white mb-4">🎯 Prepare Your Shots</h2>
              
              <div className="flex items-center gap-3 mb-6">
                <label className="text-white font-semibold">Rounds:</label>
                <input 
                  className="bg-white/20 border-2 border-white/30 text-white px-4 py-2 w-20 rounded-lg focus:outline-none focus:ring-2 focus:ring-white/50" 
                  type="number" 
                  min={1} 
                  max={10} 
                  value={roundCount} 
                  onChange={(e) => setRoundCount(Number(e.target.value))} 
                />
                <button 
                  className="px-4 py-2 bg-red-500 text-white rounded-lg font-semibold ml-auto"
                  onClick={reset}
                >
                  🔄 Reset
                </button>
              </div>

              <div className="mb-4">
                <div className="text-white/80 mb-2">Shots Taken: {shots.length}/{roundCount}</div>
                {totalScore !== null && (
                  <div className="p-4 bg-gradient-to-r from-yellow-400 to-orange-500 rounded-xl mb-3">
                    <div className="text-2xl font-bold text-white text-center">
                      🎯 Total Score: {totalScore}/{roundCount}
                    </div>
                    <div className="text-sm text-white/90 text-center mt-1">
                      {totalScore === roundCount ? '🏆 Perfect Score!' : totalScore > roundCount / 2 ? '👍 Good Job!' : '💪 Keep Practicing!'}
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-3 gap-3">
                <button 
                  className="px-6 py-4 bg-gradient-to-br from-blue-500 to-blue-600 text-white rounded-xl font-bold text-lg shadow-lg disabled:opacity-50 disabled:cursor-not-allowed"
                  onClick={() => handleShoot(0)} 
                  disabled={!canShoot}
                >
                  ⬅️ Left
                </button>
                <button 
                  className="px-6 py-4 bg-gradient-to-br from-green-500 to-green-600 text-white rounded-xl font-bold text-lg shadow-lg disabled:opacity-50 disabled:cursor-not-allowed"
                  onClick={() => handleShoot(1)} 
                  disabled={!canShoot}
                >
                  ⬆️ Middle
                </button>
                <button 
                  className="px-6 py-4 bg-gradient-to-br from-purple-500 to-purple-600 text-white rounded-xl font-bold text-lg shadow-lg disabled:opacity-50 disabled:cursor-not-allowed"
                  onClick={() => handleShoot(2)} 
                  disabled={!canShoot}
                >
                  ➡️ Right
                </button>
              </div>

              <div className="mt-4 text-white/70 text-sm">
                {isAnimating 
                  ? '⚽ Animation in progress...' 
                  : shots.length < roundCount 
                    ? '💡 Click a direction to shoot!' 
                    : '✅ All shots completed!'}
              </div>
            </div>

            {/* Actions */}
            <div className="glass-effect rounded-3xl p-6 card-hover animate-slideInUp" style={{ animationDelay: '0.3s' }}>
              <h2 className="text-2xl font-bold text-white mb-4">🎮 Game Actions</h2>
              
              <div className="space-y-4">
                <button 
                  className="w-full px-6 py-4 bg-gradient-to-r from-indigo-600 to-purple-600 text-white rounded-xl font-bold text-lg shadow-xl disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  disabled={!game.canSubmit || !allShotsCompleted} 
                  onClick={handleSubmit}
                >
                  {game.isSubmitting ? (
                    <>
                      <div className="animate-spin h-5 w-5 border-2 border-white border-t-transparent rounded-full"></div>
                      Submitting to Blockchain...
                    </>
                  ) : (
                    <>🚀 Submit Score to Blockchain</>
                  )}
                </button>

                <button 
                  className="w-full px-6 py-4 bg-gradient-to-r from-yellow-500 to-orange-500 text-white rounded-xl font-bold text-lg shadow-xl disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  disabled={!game.canDecrypt} 
                  onClick={handleDecrypt}
                >
                  {game.isDecrypting ? (
                    <>
                      <div className="animate-spin h-5 w-5 border-2 border-white border-t-transparent rounded-full"></div>
                      Decrypting...
                    </>
                  ) : (
                    <>🔓 Decrypt Scores</>
                  )}
                </button>

                <button 
                  className="w-full px-6 py-4 bg-white/20 text-white rounded-xl font-bold text-lg shadow-lg disabled:opacity-50 disabled:cursor-not-allowed hover:bg-white/30"
                  disabled={!game.canGet} 
                  onClick={game.refreshHandles}
                >
                  🔄 Refresh Handles
                </button>

                {game.message && (
                  <div className="p-4 bg-white/10 rounded-lg text-white text-sm border border-white/20">
                    📝 {game.message}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Blockchain Scores Display */}
          <div className="glass-effect rounded-3xl p-6 animate-slideInUp" style={{ animationDelay: '0.4s' }}>
            <h2 className="text-3xl font-bold text-white mb-6 text-center">🏆 Blockchain Scores</h2>
            
            <div className="grid md:grid-cols-3 gap-6">
              <div className="bg-white/10 rounded-2xl p-6 border-2 border-white/20 text-center">
                <div className="text-white/70 text-sm mb-2">Last Score</div>
                <div className="text-5xl font-bold text-white mb-3">
                  {game.clearLastScore !== undefined ? String(game.clearLastScore) : "-"}
                </div>
                <div className="text-white/50 text-xs break-all">
                  {game.lastScoreHandle ? `Handle: ${String(game.lastScoreHandle).slice(0, 20)}...` : 'No data yet'}
                </div>
              </div>

              <div className="bg-gradient-to-br from-yellow-500/20 to-orange-500/20 rounded-2xl p-6 border-2 border-yellow-500/30 text-center">
                <div className="text-white/70 text-sm mb-2">🌟 Your Best Score</div>
                <div className="text-5xl font-bold text-yellow-300 mb-3">
                  {game.clearBestScore !== undefined ? String(game.clearBestScore) : "-"}
                </div>
                <div className="text-white/50 text-xs break-all">
                  {game.bestScoreHandle ? `Handle: ${String(game.bestScoreHandle).slice(0, 20)}...` : 'No data yet'}
                </div>
              </div>

              <div className="bg-gradient-to-br from-purple-500/20 to-pink-500/20 rounded-2xl p-6 border-2 border-purple-500/30 text-center">
                <div className="text-white/70 text-sm mb-2">👑 Global Best</div>
                <div className="text-5xl font-bold text-purple-300 mb-3">
                  {game.clearGlobalBestScore !== undefined ? String(game.clearGlobalBestScore) : "-"}
                </div>
                <div className="text-white/50 text-xs break-all">
                  {game.globalBestScoreHandle ? `Handle: ${String(game.globalBestScoreHandle).slice(0, 20)}...` : 'No data yet'}
                </div>
              </div>
            </div>
            
            <div className="mt-4 text-center text-white/60 text-sm">
              Click "Decrypt Scores" to view encrypted blockchain data
            </div>
          </div>
        </div>
      ) : (
        <div className="max-w-2xl mx-auto glass-effect rounded-3xl p-12 text-center animate-slideInUp">
          <div className="text-6xl mb-4">⚠️</div>
          <h2 className="text-2xl font-bold text-white mb-3">
            {!isConnected ? "Wallet Not Connected" : "Contract Not Deployed"}
          </h2>
          <p className="text-white/80">
            {!isConnected
              ? "Please connect your wallet to continue."
              : chainId !== undefined
                ? "PenaltyGame is not deployed on this network."
                : ""}
          </p>
        </div>
      )}
    </div>
  );
}
