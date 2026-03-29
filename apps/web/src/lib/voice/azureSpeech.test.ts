import { describe, expect, it } from 'vitest';
import { extractBlendShapeFrames } from './azureSpeech';

describe('extractBlendShapeFrames', () => {
  it('returns embedded BlendShapes frame arrays', () => {
    const frames = extractBlendShapeFrames(
      JSON.stringify({
        FrameIndex: 0,
        BlendShapes: [
          [0.1, 0.2],
          [0.3, 0.4],
        ],
      })
    );

    expect(frames).toEqual([
      [0.1, 0.2],
      [0.3, 0.4],
    ]);
  });

  it('normalizes a single flat numeric frame', () => {
    expect(extractBlendShapeFrames(JSON.stringify([0.5, 0.25]))).toEqual([[0.5, 0.25]]);
  });

  it('returns an empty array for invalid payloads', () => {
    expect(extractBlendShapeFrames('{"BlendShapes":"bad"}')).toEqual([]);
    expect(extractBlendShapeFrames('not-json')).toEqual([]);
  });
});
