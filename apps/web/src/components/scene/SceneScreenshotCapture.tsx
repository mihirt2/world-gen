'use client';

import { useEffect, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { CompiledSceneManifest, VisualViewCapture } from '@world-gen/scene-schema';
import { buildSceneCaptureViews } from '@/lib/scene/captureViews';

interface SceneScreenshotCaptureProps {
  manifest: CompiledSceneManifest;
  onCapture: (captures: VisualViewCapture[]) => Promise<void>;
  disabled?: boolean;
  captureCycle: number;
  delayMs?: number;
  logPrefix?: string;
  maxViews?: number;
  maxWidth?: number;
}

function capturePngBase64(
  gl: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  logPrefix: string,
  maxWidth?: number,
): string {
  try {
    const rendererSize = gl.getSize(new THREE.Vector2());
    const pixelRatio = gl.getPixelRatio();
    const width = Math.max(1, Math.floor(rendererSize.x * pixelRatio));
    const height = Math.max(1, Math.floor(rendererSize.y * pixelRatio));
    const target = new THREE.WebGLRenderTarget(width, height, {
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      depthBuffer: true,
      stencilBuffer: false,
    });
    const previousTarget = gl.getRenderTarget();
    gl.setRenderTarget(target);
    gl.render(scene, camera);

    const pixels = new Uint8Array(width * height * 4);
    gl.readRenderTargetPixels(target, 0, 0, width, height, pixels);
    gl.setRenderTarget(previousTarget);
    target.dispose();

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not create 2D context for screenshot capture');
    }

    const imageData = ctx.createImageData(width, height);
    const rowStride = width * 4;
    for (let y = 0; y < height; y += 1) {
      const srcStart = (height - 1 - y) * rowStride;
      const dstStart = y * rowStride;
      imageData.data.set(pixels.subarray(srcStart, srcStart + rowStride), dstStart);
    }
    ctx.putImageData(imageData, 0, 0);
    if (maxWidth && width > maxWidth) {
      const scaledHeight = Math.max(1, Math.round((height * maxWidth) / width));
      const scaledCanvas = document.createElement('canvas');
      scaledCanvas.width = maxWidth;
      scaledCanvas.height = scaledHeight;
      const scaledCtx = scaledCanvas.getContext('2d');
      if (!scaledCtx) {
        throw new Error('Could not create 2D context for scaled screenshot capture');
      }
      scaledCtx.drawImage(canvas, 0, 0, maxWidth, scaledHeight);
      return scaledCanvas.toDataURL('image/png').replace(/^data:image\/png;base64,/, '');
    }

    return canvas.toDataURL('image/png').replace(/^data:image\/png;base64,/, '');
  } catch (error) {
    console.warn(`${logPrefix} render-target capture failed, falling back to canvas capture`, error);
    return gl.domElement.toDataURL('image/png').replace(/^data:image\/png;base64,/, '');
  }
}

function createCaptureCamera(camera: THREE.Camera): THREE.Camera {
  if (camera instanceof THREE.PerspectiveCamera) {
    const clone = camera.clone();
    clone.aspect = camera.aspect;
    clone.fov = camera.fov;
    clone.near = camera.near;
    clone.far = camera.far;
    clone.zoom = camera.zoom;
    clone.updateProjectionMatrix();
    return clone;
  }

  if (camera instanceof THREE.OrthographicCamera) {
    const clone = camera.clone();
    clone.left = camera.left;
    clone.right = camera.right;
    clone.top = camera.top;
    clone.bottom = camera.bottom;
    clone.near = camera.near;
    clone.far = camera.far;
    clone.zoom = camera.zoom;
    clone.updateProjectionMatrix();
    return clone;
  }

  return camera.clone();
}

function updateCaptureCamera(camera: THREE.Camera) {
  if (camera instanceof THREE.PerspectiveCamera || camera instanceof THREE.OrthographicCamera) {
    camera.updateProjectionMatrix();
  }
  camera.updateMatrixWorld();
}

export function SceneScreenshotCapture({
  manifest,
  onCapture,
  disabled = false,
  captureCycle,
  delayMs = 1500,
  logPrefix = '[scene-capture]',
  maxViews,
  maxWidth,
}: SceneScreenshotCaptureProps) {
  const { gl, camera, scene } = useThree();
  const firedRef = useRef(false);

  useEffect(() => {
    firedRef.current = false;
  }, [captureCycle, manifest]);

  useEffect(() => {
    if (disabled || firedRef.current) return;

    const timer = setTimeout(() => {
      if (disabled || firedRef.current) return;
      firedRef.current = true;

      void (async () => {
        const capturePlan = buildSceneCaptureViews(manifest);
        const selectedViews = typeof maxViews === 'number' ? capturePlan.slice(0, maxViews) : capturePlan;
        const captures: VisualViewCapture[] = [];

        try {
          for (const view of selectedViews) {
            const yaw = THREE.MathUtils.degToRad(view.yaw_deg);
            const pitch = THREE.MathUtils.degToRad(view.pitch_deg);
            const horizontalDistance = Math.cos(pitch) * view.distance;
            const target = new THREE.Vector3(...view.target);
            const captureCamera = createCaptureCamera(camera);

            captureCamera.position.set(
              target.x + Math.sin(yaw) * horizontalDistance,
              target.y + Math.sin(pitch) * view.distance,
              target.z + Math.cos(yaw) * horizontalDistance,
            );
            captureCamera.lookAt(target);
            updateCaptureCamera(captureCamera);
            scene.updateMatrixWorld(true);
            gl.render(scene, captureCamera);
            await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));
            gl.render(scene, captureCamera);

            captures.push({
              view_id: view.view_id,
              yaw_deg: view.yaw_deg,
              pitch_deg: view.pitch_deg,
              distance: view.distance,
              image_base64: capturePngBase64(gl, scene, captureCamera, logPrefix, maxWidth),
            });
          }

          if (captures.length > 0) {
            await onCapture(captures);
          }
        } catch (error) {
          console.error(`${logPrefix} screenshot capture failed`, error);
          firedRef.current = false;
        } finally {
          gl.render(scene, camera);
        }
      })();
    }, delayMs);

    return () => clearTimeout(timer);
  }, [camera, delayMs, disabled, gl, logPrefix, manifest, maxViews, maxWidth, onCapture, scene]);

  return null;
}
