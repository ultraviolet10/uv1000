import { describe, expect, it } from "vitest";
import { createLogger, setupLogging } from "../index.js";

describe("@repo/log", () => {
  it("configures logging and hands out namespaced loggers", async () => {
    await setupLogging("test-app", { level: "error" });

    const logger = createLogger("test-app", "subsystem");
    expect(typeof logger.info).toBe("function");
    expect(typeof logger.error).toBe("function");

    // Should not throw when emitting.
    logger.debug("below threshold, dropped");
    logger.error("emitted at error level: {detail}", { detail: "ok" });
  });
});
