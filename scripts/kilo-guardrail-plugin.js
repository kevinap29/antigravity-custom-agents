import path from "node:path";
import { evaluateCommandLine } from "../guardrails/sdlc-guardrails.mjs";

export const SdlcGuardrails = async ({ directory }) => ({
  "tool.execute.before": async (input, output) => {
    if (input.tool !== "bash") return;
    const args = output?.args;
    if (!args || typeof args.command !== "string" || !args.command.trim()) {
      throw new Error("[SDLC Guardrail] Missing or unreadable bash command blocked.");
    }
    const cwd = args.workdir === undefined ? directory : args.workdir;
    if (typeof cwd !== "string" || !path.isAbsolute(cwd)) {
      throw new Error("[SDLC Guardrail] Missing or unreadable bash working directory blocked.");
    }
    const reason = evaluateCommandLine(args.command, { cwd });
    if (reason) throw new Error(reason);
  },
});
