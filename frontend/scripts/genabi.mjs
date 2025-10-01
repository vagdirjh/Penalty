import { execSync } from "child_process";
import * as fs from "fs";
import * as path from "path";

const CONTRACT_NAME = "PenaltyGame";
const rel = "../backend";
const outdir = path.resolve("./abi");

if (!fs.existsSync(outdir)) {
  fs.mkdirSync(outdir);
}

const dir = path.resolve(rel);
const dirname = path.basename(dir);

const line = "\n===================================================================\n";

if (!fs.existsSync(dir)) {
  console.error(
    `${line}Unable to locate ${rel}. Expecting <root>/Penalty/${dirname}${line}`
  );
  process.exit(1);
}

if (!fs.existsSync(outdir)) {
  console.error(`${line}Unable to locate ${outdir}.${line}`);
  process.exit(1);
}

const deploymentsDir = path.join(dir, "deployments");

function readDeployment(chainName, chainId, contractName, optional) {
  const chainDeploymentDir = path.join(deploymentsDir, chainName);
  if (!fs.existsSync(chainDeploymentDir)) {
    console.error(
      `${line}Unable to locate '${chainDeploymentDir}' directory.\n\n1. Goto '${dirname}' directory\n2. Run 'npx hardhat deploy --network ${chainName}'.${line}`
    );
    if (!optional) {
      process.exit(1);
    }
    return undefined;
  }
  const jsonString = fs.readFileSync(
    path.join(chainDeploymentDir, `${contractName}.json`),
    "utf-8"
  );
  const obj = JSON.parse(jsonString);
  obj.chainId = chainId;
  return obj;
}

// Be tolerant if localhost deployment is missing when building CI/clean env.
// If missing, we will compile backend to generate artifacts and use ABI from there.
let deployLocalhost = readDeployment("localhost", 31337, CONTRACT_NAME, true);
if (!deployLocalhost) {
  try {
    // try to compile backend to generate deployments via hardhat-deploy? fallback to artifacts
    execSync("npx hardhat compile", { cwd: dir, stdio: "inherit" });
  } catch {}
  // Try artifacts as last resort
  const artifactPath = path.join(dir, "deployments", "localhost", `${CONTRACT_NAME}.json`);
  if (fs.existsSync(artifactPath)) {
    const obj = JSON.parse(fs.readFileSync(artifactPath, "utf-8"));
    obj.chainId = 31337;
    deployLocalhost = obj;
  } else {
    // Hard fallback: read ABI from hardhat artifacts if deployments not present
    const artifactAbiPath = path.join(dir, "artifacts", "contracts", `${CONTRACT_NAME}.sol`, `${CONTRACT_NAME}.json`);
    if (fs.existsSync(artifactAbiPath)) {
      const obj = JSON.parse(fs.readFileSync(artifactAbiPath, "utf-8"));
      deployLocalhost = { abi: obj.abi, address: "0x0000000000000000000000000000000000000000", chainId: 31337 };
    }
  }
}
let deploySepolia = readDeployment("sepolia", 11155111, CONTRACT_NAME, true);
if (!deploySepolia) {
  const abi = deployLocalhost?.abi ?? JSON.parse(fs.readFileSync(path.join(dir, "artifacts", "contracts", `${CONTRACT_NAME}.sol`, `${CONTRACT_NAME}.json`), "utf-8")).abi;
  deploySepolia = { abi, address: "0x0000000000000000000000000000000000000000" };
}

if (deployLocalhost && deploySepolia && deployLocalhost.abi && deploySepolia.abi) {
  if (JSON.stringify(deployLocalhost.abi) !== JSON.stringify(deploySepolia.abi)) {
    console.error(
      `${line}Deployments on localhost and Sepolia differ. Cant use the same abi on both networks. Consider re-deploying the contracts on both networks.${line}`
    );
    process.exit(1);
  }
}

const tsCode = `
/*
  This file is auto-generated.
  Command: 'npm run genabi'
*/
export const ${CONTRACT_NAME}ABI = ${JSON.stringify({ abi: deployLocalhost.abi }, null, 2)} as const;
\n`;
const tsAddresses = `
/*
  This file is auto-generated.
  Command: 'npm run genabi'
*/
export const ${CONTRACT_NAME}Addresses = { 
  "11155111": { address: "${deploySepolia.address}", chainId: 11155111, chainName: "sepolia" },
  "31337": { address: "${deployLocalhost.address}", chainId: 31337, chainName: "hardhat" },
};
`;

fs.writeFileSync(path.join(outdir, `${CONTRACT_NAME}ABI.ts`), tsCode, "utf-8");
fs.writeFileSync(path.join(outdir, `${CONTRACT_NAME}Addresses.ts`), tsAddresses, "utf-8");
