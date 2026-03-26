// tests/action-verifier.test.ts — Unit tests for action verification
import { describe, it, expect } from 'vitest';
import { isMutatingTool } from '../src/automation/action-verifier.js';

describe('Action Verifier', () => {
  describe('isMutatingTool', () => {
    it('should identify tap as mutating', () => {
      expect(isMutatingTool('tap')).toBe(true);
    });

    it('should identify swipe as mutating', () => {
      expect(isMutatingTool('swipe')).toBe(true);
    });

    it('should identify input_text as mutating', () => {
      expect(isMutatingTool('input_text')).toBe(true);
    });

    it('should identify press_key as mutating', () => {
      expect(isMutatingTool('press_key')).toBe(true);
    });

    it('should identify open_app as mutating', () => {
      expect(isMutatingTool('open_app')).toBe(true);
    });

    it('should identify close_app as mutating', () => {
      expect(isMutatingTool('close_app')).toBe(true);
    });

    it('should identify smart_click as mutating', () => {
      expect(isMutatingTool('smart_click')).toBe(true);
    });

    it('should NOT identify list_devices as mutating', () => {
      expect(isMutatingTool('list_devices')).toBe(false);
    });

    it('should NOT identify capture_screenshot as mutating', () => {
      expect(isMutatingTool('capture_screenshot')).toBe(false);
    });

    it('should NOT identify get_ui_tree as mutating', () => {
      expect(isMutatingTool('get_ui_tree')).toBe(false);
    });

    it('should NOT identify list_apps as mutating', () => {
      expect(isMutatingTool('list_apps')).toBe(false);
    });
  });
});
