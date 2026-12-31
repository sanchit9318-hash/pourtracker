import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

export interface CompressedDrinkImage {
  uri: string;
  base64: string;
  width: number;
  height: number;
}

export type ImageSourceType = 'camera' | 'gallery';

export class ImagePermissionError extends Error {
  public readonly source: ImageSourceType;
  public readonly permanentlyDenied: boolean;

  constructor(source: ImageSourceType, permanentlyDenied: boolean, message: string) {
    super(message);
    this.name = 'ImagePermissionError';
    this.source = source;
    this.permanentlyDenied = permanentlyDenied;
  }
}

const MAX_WIDTH_PX = 1024;
const JPEG_QUALITY = 0.75;

function stripDataUrlPrefix(raw: string): string {
  return raw.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/i, '').trim();
}

/**
 * Resizes (only when width > 1024px) and compresses an image on-device to JPEG
 * using the modern SDK 58 ImageManipulator contextual API.
 */
export async function compressDrinkImageUri(
  uri: string,
  originalWidth?: number
): Promise<CompressedDrinkImage> {
  const context = ImageManipulator.manipulate(uri);
  if (typeof originalWidth === 'number' && originalWidth > MAX_WIDTH_PX) {
    context.resize({ width: MAX_WIDTH_PX });
  }
  const rendered = await context.renderAsync();
  const saved = await rendered.saveAsync({
    format: SaveFormat.JPEG,
    compress: JPEG_QUALITY,
    base64: true,
  });

  const cleanBase64 = saved.base64 ? stripDataUrlPrefix(saved.base64) : '';
  if (!cleanBase64) {
    throw new Error('Could not encode photo as JPEG base64.');
  }

  return {
    uri: saved.uri,
    base64: cleanBase64,
    width: saved.width,
    height: saved.height,
  };
}

export async function captureDrinkPhoto(): Promise<CompressedDrinkImage | null> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) {
    throw new ImagePermissionError(
      'camera',
      perm.canAskAgain === false,
      perm.canAskAgain === false
        ? 'Camera permission is disabled. Open Android Settings to enable Camera access for PourTracker.'
        : 'Camera permission is required to scan drinks.'
    );
  }

  const result = await ImagePicker.launchCameraAsync({
    mediaTypes: ['images'],
    quality: 0.9,
    allowsEditing: false,
    exif: false,
  });

  if (result.canceled || !result.assets?.[0]) {
    return null;
  }

  const asset = result.assets[0];
  return compressDrinkImageUri(asset.uri, asset.width);
}

export async function pickDrinkPhotoFromGallery(): Promise<CompressedDrinkImage | null> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    throw new ImagePermissionError(
      'gallery',
      perm.canAskAgain === false,
      perm.canAskAgain === false
        ? 'Photo library permission is disabled. Open Android Settings to allow gallery access for PourTracker.'
        : 'Photo gallery permission is required to choose a drink photo.'
    );
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 0.9,
    allowsEditing: false,
    exif: false,
  });

  if (result.canceled || !result.assets?.[0]) {
    return null;
  }

  const asset = result.assets[0];
  return compressDrinkImageUri(asset.uri, asset.width);
}
