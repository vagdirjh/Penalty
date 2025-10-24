import { DeployFunction } from "hardhat-deploy/types";
import { HardhatRuntimeEnvironment } from "hardhat/types";

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const { deployer } = await hre.getNamedAccounts();
  const { deploy, log } = hre.deployments;

  const deployedPenaltyGame = await deploy("PenaltyGame", {
    from: deployer,
    log: true,
  });

  log(`PenaltyGame contract: ${deployedPenaltyGame.address}`);
};
export default func;
func.id = "deploy_penalty_game"; // prevent reexecution
func.tags = ["PenaltyGame"];
