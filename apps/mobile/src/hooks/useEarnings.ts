import { useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ethers } from 'ethers';

const PAYOUTS_ABI = [
  'function getPendingPayout(address wallet) external view returns (uint256)',
];

const API_URL = process.env.API_URL ?? 'https://api.nodeaura.io';

function formatUsdc(raw: bigint | number): string {
  const n = typeof raw === 'bigint' ? raw : BigInt(Math.floor(raw));
  return (Number(n) / 1_000_000).toFixed(2);
}

export function useEarnings(walletAddress: string | null) {
  const [pendingUsdc,   setPending] = useState('0.00');
  const [todayEarnings, setToday]   = useState('0.00');
  const [totalEarnings, setTotal]   = useState('0.00');
  const [payoutMethod,  setMethod]  = useState('usdc');

  useEffect(() => {
    if (!walletAddress) return;
    fetchEarnings(walletAddress);
    const t = setInterval(() => fetchEarnings(walletAddress), 60_000);
    return () => clearInterval(t);
  }, [walletAddress]);

  const fetchEarnings = async (addr: string) => {
    const method = await AsyncStorage.getItem('payoutMethod') ?? 'usdc';
    setMethod(method);
    const nodeId = await AsyncStorage.getItem('nodeId');
    if (nodeId) {
      try {
        const res  = await fetch(`${API_URL}/v1/node/earnings/${nodeId}`);
        const data = await res.json();
        if (data.total_usdc)   setTotal(formatUsdc(BigInt(data.total_usdc)));
        if (data.today_usdc)   setToday(formatUsdc(BigInt(data.today_usdc)));
        if (data.pending_usdc) setPending(formatUsdc(BigInt(data.pending_usdc)));
        return;
      } catch {}
    }
    // Fallback: on-chain read for USDC wallet users
    if (method !== 'usdc') return;
    try {
      const contract = process.env.PAYOUTS_CONTRACT_ADDRESS;
      if (!contract) return;
      const provider = new ethers.JsonRpcProvider(process.env.PEAQ_RPC_URL ?? 'https://erpc.peaq.network');
      const c        = new ethers.Contract(contract, PAYOUTS_ABI, provider);
      const pending  = await c.getPendingPayout(addr) as bigint;
      setPending(formatUsdc(pending));
    } catch {}
  };

  return { pendingUsdc, todayEarnings, totalEarnings, payoutMethod };
}
