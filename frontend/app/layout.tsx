import "./globals.css";
import type { Metadata } from "next";
import { InMemoryStorageProvider } from "@/fhevm/internal/StorageProvider";
import { MetaMaskProvider } from "@/hooks/metamask/useMetaMaskProvider";
import { MetaMaskEthersSignerProvider } from "@/hooks/metamask/useMetaMaskEthersSigner";

export const metadata: Metadata = {
  title: "PenaltyChain",
  description: "Penalty game using Zama FHEVM",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const initialMockChains = { 31337: "http://localhost:8545" } as const;
  return (
    <html lang="en">
      <body>
        <MetaMaskProvider>
          <MetaMaskEthersSignerProvider initialMockChains={initialMockChains}>
            <InMemoryStorageProvider>
              {children}
            </InMemoryStorageProvider>
          </MetaMaskEthersSignerProvider>
        </MetaMaskProvider>
      </body>
    </html>
  );
}
