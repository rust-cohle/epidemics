import * as path from "path";
import { config } from "../../config";

export function getScenarioPath(scenarioType: string, scenarioName: string): string {
    return path.join(config.resources.scenariosRoot, scenarioType, scenarioName);
}
