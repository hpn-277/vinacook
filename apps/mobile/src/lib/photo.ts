import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";

const MAX_SIDE = 1600;

/** Same re-encode as the web's downscale(): JPEG 0.8, long edge at most MAX_SIDE. */
async function downscale(asset: ImagePicker.ImagePickerAsset): Promise<string> {
  const context = ImageManipulator.manipulate(asset.uri);
  const long = Math.max(asset.width, asset.height);
  if (long > MAX_SIDE) context.resize(asset.width >= asset.height ? { width: MAX_SIDE, height: null } : { width: null, height: MAX_SIDE });
  const image = await context.renderAsync();
  return (await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 })).uri;
}

/** A downscaled JPEG's local uri, or null when the user cancelled. Throws when the camera is denied or the image unreadable. */
export async function pickPhoto(source: "camera" | "library"): Promise<string | null> {
  if (source === "camera" && !(await ImagePicker.requestCameraPermissionsAsync()).granted) throw new Error("camera denied");
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: "images" };
  const result = source === "camera" ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  return result.canceled ? null : downscale(result.assets[0]);
}
