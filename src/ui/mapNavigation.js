import * as Cesium from 'cesium';
import {
  readCameraTargetFrame,
  setCameraTargetFrame,
} from './cameraOrientationControls.js';
/** Adjust around the inspected point using the existing camera target frame. */
export function adjustMapCamera(viewer, navigation, action) {
  const controls = viewer?.scene?.screenSpaceCameraController;
  const zoom = action === 'in' || action === 'out';
  if (
    !controls ||
    controls.enableInputs === false ||
    (zoom && controls.enableZoom === false) ||
    (!zoom &&
      (controls.enableRotate === false || controls.enableLook === false)) ||
    (action === 'tilt' && controls.enableTilt === false)
  )
    return false;
  const adjust = () => {
    const frame = readCameraTargetFrame(viewer);
    if (!frame) return false;
    if (zoom)
      frame.range = Cesium.Math.clamp(
        frame.range * (action === 'in' ? 0.7 : 1 / 0.7),
        controls.minimumZoomDistance || 1,
        controls.maximumZoomDistance || Infinity,
      );
    else if (action === 'north') frame.heading = 0;
    else if (action === 'tilt')
      frame.pitch = Cesium.Math.toRadians(
        frame.pitch < Cesium.Math.toRadians(-55) ? -35 : -89,
      );
    else frame.heading += Cesium.Math.toRadians(action === 'left' ? -20 : 20);
    return setCameraTargetFrame(viewer, frame);
  };
  return navigation?.runOrientation
    ? navigation.runOrientation('camera', adjust)
    : adjust();
}
