import { useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ethers } from 'ethers';

const USDC_ABI = ['function balanceOf(address owner) external view returns (uint256)'];

export function useWallet() {
  const [walletAddress, setAddress] = useState<string | null>(null);
  const [usdcBalance,   setBalance] = useState('0.00');
  const [payoutMethod,  setMethod]  = useState('usdc');
  const [payoutDest,    setDest]    = useState('');

  useEffect(() => {
    loadWallet();
    const t = setInterval(loadWallet, 120_000);
    return () => clearInterval(t);
  }, []);

  const loadWallet = async () => {
    const addr   = await AsyncStorage.getItem('walletAddress');
    const method = await AsyncStorage.getItem('payoutMethod') ?? 'usdc';
    const dest   = await AsyncStorage.getItem('payoutDestination') ?? '';
    setAddress(addr);
    setMethod(method);
    setDest(dest);
    if (addr && method === 'usdc') fetchUsdcBalance(addr);
  };

  const fetchUsdcBalance = async (addr: string) => {
    try {
      const usdc = process.env.USDC_ADDRESS;
      if (!usdc) return;
      const provider = new ethers.JsonRpcProvider(process.env.PEAQ_RPC_URL ?? 'https://erpc.peaq.network');
      const token    = new ethers.Contract(usdc, USDC_ABI, provider);
      const raw      = await token.balanceOf(addr) as bigint;
      setBalance((Number(raw) / 1_000_000).toFixed(2));
    } catch {}
  };

  return { walletAddress, usdcBalance, payoutMethod, payoutDest };
}
