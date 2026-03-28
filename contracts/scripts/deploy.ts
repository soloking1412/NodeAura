import { ethers } from "hardhat";

/**
 * Deploy NodeAuraPayouts with USDC on peaq.
 * peaq testnet:  https://erpc.agung.peaq.network  (chainId 9990)
 * peaq mainnet:  https://erpc.peaq.network         (chainId 3338)
 */

const USDC_ADDRESSES: Record<number, string> = {
  9990: "0x0000000000000000000000000000000000000000", // testnet: MockUSDC deployed below
  3338: "0x0000000000000000000000000000000000000000", // mainnet: Wormhole USDC (fill after bridge)
};

async function main() {
  const [deployer] = await ethers.getSigners();
  const network    = await ethers.provider.getNetwork();
  const chainId    = Number(network.chainId);

  console.log("=== NodeAura Deployment ===");
  console.log("Network:", network.name, `(chainId ${chainId})`);
  console.log("Deployer:", deployer.address);
  console.log("Balance:", ethers.formatEther(await ethers.provider.getBalance(deployer.address)), "PEAQ");

  let usdcAddress = USDC_ADDRESSES[chainId] ?? USDC_ADDRESSES[9990];

  // On testnet deploy a mock USDC for end-to-end testing
  if (chainId === 9990 || process.env.DEPLOY_MOCK_USDC === "true") {
    console.log("\nDeploying MockUSDC...");
    const MockUSDC = await ethers.getContractFactory("MockUSDC");
    const mockUsdc = await MockUSDC.deploy();
    await mockUsdc.waitForDeployment();
    usdcAddress = await mockUsdc.getAddress();
    console.log("MockUSDC:", usdcAddress);
  }

  const treasury      = process.env.TREASURY_ADDRESS       ?? deployer.address;
  const ecosystemFund = process.env.ECOSYSTEM_FUND_ADDRESS ?? deployer.address;

  console.log("\nDeploying NodeAuraPayouts...");
  const NodeAuraPayouts = await ethers.getContractFactory("NodeAuraPayouts");
  const payouts = await NodeAuraPayouts.deploy(usdcAddress, treasury, ecosystemFund);
  await payouts.waitForDeployment();

  const addr = await payouts.getAddress();
  console.log("NodeAuraPayouts:", addr);
  console.log("\n=== Add to .env ===");
  console.log(`PAYOUTS_CONTRACT_ADDRESS=${addr}`);
  console.log(`USDC_ADDRESS=${usdcAddress}`);
}

main().catch((err) => { console.error(err); process.exitCode = 1; });
