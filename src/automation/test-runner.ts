// src/automation/test-runner.ts — Execute ordered test scenario steps
import { createLogger } from '../utils/logger.js';
import { tap, swipe, inputText, pressKey } from '../adb/input-controller.js';
import { openApp, closeApp } from '../adb/app-manager.js';
import { findElement, clickElement, waitForElement, assertElementExists, type ElementSelector } from '../uiautomator/element-finder.js';
import { captureScreenshot } from '../vision/screenshot.js';
import { deviceManager } from '../adb/device-manager.js';

const log = createLogger('test-runner');

export interface TestStep {
  /** Step identifier */
  name: string;
  /** Action to perform */
  action: string;
  /** Action arguments */
  args: Record<string, unknown>;
  /** Optional assertion to verify after action */
  assert?: {
    type: 'element_exists' | 'element_not_exists' | 'text_visible';
    selector?: ElementSelector;
    text?: string;
    timeoutMs?: number;
  };
  /** Delay after action in ms */
  delayAfter?: number;
}

export interface TestResult {
  stepName: string;
  status: 'pass' | 'fail' | 'skip';
  durationMs: number;
  error?: string;
  screenshot?: string; // base64
}

export interface TestScenarioResult {
  name: string;
  totalSteps: number;
  passed: number;
  failed: number;
  skipped: number;
  results: TestResult[];
  durationMs: number;
}

/**
 * Run a test scenario (ordered list of steps).
 */
export async function runTestScenario(
  scenarioName: string,
  steps: TestStep[],
  options: {
    deviceId?: string;
    stopOnFailure?: boolean;
    captureScreenshotsOnFailure?: boolean;
  } = {}
): Promise<TestScenarioResult> {
  const {
    deviceId,
    stopOnFailure = false,
    captureScreenshotsOnFailure = true,
  } = options;

  const resolved = await deviceManager.resolveDeviceId(deviceId);
  const scenarioStart = Date.now();

  const result: TestScenarioResult = {
    name: scenarioName,
    totalSteps: steps.length,
    passed: 0,
    failed: 0,
    skipped: 0,
    results: [],
    durationMs: 0,
  };

  let shouldSkip = false;

  for (const step of steps) {
    if (shouldSkip) {
      result.results.push({
        stepName: step.name,
        status: 'skip',
        durationMs: 0,
      });
      result.skipped++;
      continue;
    }

    const stepStart = Date.now();
    let status: TestResult['status'] = 'pass';
    let error: string | undefined;
    let screenshot: string | undefined;

    try {
      // Execute the action
      await executeTestAction(step.action, step.args, resolved);

      // Wait if specified
      if (step.delayAfter) {
        await new Promise(resolve => setTimeout(resolve, step.delayAfter));
      }

      // Run assertion if specified
      if (step.assert) {
        await runAssertion(step.assert, resolved);
      }
    } catch (err) {
      status = 'fail';
      error = err instanceof Error ? err.message : String(err);

      // Capture screenshot on failure
      if (captureScreenshotsOnFailure) {
        try {
          const sc = await captureScreenshot(resolved);
          screenshot = sc.base64;
        } catch {
          // Ignore screenshot failure
        }
      }

      if (stopOnFailure) {
        shouldSkip = true;
      }
    }

    const stepResult: TestResult = {
      stepName: step.name,
      status,
      durationMs: Date.now() - stepStart,
      error,
      screenshot,
    };

    result.results.push(stepResult);
    if (status === 'pass') result.passed++;
    else result.failed++;

    log.info(`Step "${step.name}": ${status}`, {
      durationMs: stepResult.durationMs,
      ...(error ? { error } : {}),
    });
  }

  result.durationMs = Date.now() - scenarioStart;

  log.info(`Scenario "${scenarioName}" completed`, {
    passed: result.passed,
    failed: result.failed,
    skipped: result.skipped,
    durationMs: result.durationMs,
  });

  return result;
}

async function executeTestAction(
  action: string,
  args: Record<string, unknown>,
  deviceId: string
): Promise<void> {
  switch (action) {
    case 'tap':
      await tap(args.x as number, args.y as number, deviceId);
      break;
    case 'swipe':
      await swipe(
        args.x1 as number, args.y1 as number,
        args.x2 as number, args.y2 as number,
        (args.duration as number) || 300,
        deviceId
      );
      break;
    case 'input_text':
      await inputText(args.text as string, deviceId);
      break;
    case 'press_key':
      await pressKey(args.keycode as string, deviceId);
      break;
    case 'open_app':
      await openApp(args.package_name as string, deviceId);
      break;
    case 'close_app':
      await closeApp(args.package_name as string, deviceId);
      break;
    case 'click_element':
      await clickElement(args.selector as ElementSelector, deviceId);
      break;
    case 'wait_for_element':
      await waitForElement(
        args.selector as ElementSelector,
        (args.timeout as number) || 10000,
        undefined,
        deviceId
      );
      break;
    case 'wait':
      await new Promise(resolve => setTimeout(resolve, (args.ms as number) || 1000));
      break;
    default:
      throw new Error(`Unknown test action: ${action}`);
  }
}

async function runAssertion(
  assertion: NonNullable<TestStep['assert']>,
  deviceId: string
): Promise<void> {
  switch (assertion.type) {
    case 'element_exists': {
      if (!assertion.selector) throw new Error('Assertion element_exists requires a selector');
      if (assertion.timeoutMs) {
        await waitForElement(assertion.selector, assertion.timeoutMs, undefined, deviceId);
      } else {
        const result = await assertElementExists(assertion.selector, deviceId);
        if (!result.exists) {
          throw new Error(`Assertion failed: element not found`);
        }
      }
      break;
    }
    case 'element_not_exists': {
      if (!assertion.selector) throw new Error('Assertion element_not_exists requires a selector');
      const result = await assertElementExists(assertion.selector, deviceId);
      if (result.exists) {
        throw new Error(`Assertion failed: element should not exist but was found`);
      }
      break;
    }
    case 'text_visible': {
      if (!assertion.text) throw new Error('Assertion text_visible requires text');
      const result = await assertElementExists({ textContains: assertion.text }, deviceId);
      if (!result.exists) {
        throw new Error(`Assertion failed: text "${assertion.text}" not visible`);
      }
      break;
    }
    default:
      throw new Error(`Unknown assertion type: ${assertion.type}`);
  }
}
