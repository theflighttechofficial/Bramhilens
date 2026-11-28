// Camera and location: Capacitor plugins inside the Android/iOS app, browser APIs on the web.
import { Capacitor } from '@capacitor/core'

export const isNative = () => Capacitor.isNativePlatform()

export async function takePhotoNative(): Promise<Blob | null> {
  const { Camera, CameraResultType, CameraSource } = await import('@capacitor/camera')
  const photo = await Camera.getPhoto({
    quality: 92,
    resultType: CameraResultType.Uri,
    source: CameraSource.Prompt,
    correctOrientation: true,
    width: 2400,
  })
  if (!photo.webPath) return null
  return (await fetch(photo.webPath)).blob()
}

export async function currentPosition(): Promise<{ lat: number; lon: number } | null> {
  try {
    if (isNative()) {
      const { Geolocation } = await import('@capacitor/geolocation')
      const p = await Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 15000 })
      return { lat: p.coords.latitude, lon: p.coords.longitude }
    }
    return await new Promise((resolve) => {
      if (!navigator.geolocation) return resolve(null)
      navigator.geolocation.getCurrentPosition(
        (p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude }),
        () => resolve(null),
        { enableHighAccuracy: true, timeout: 15000 },
      )
    })
  } catch {
    return null
  }
}

/**
 * Share (or save) a file such as an image or an export zip. Native apps write it to the cache folder and open the system share sheet;
 * browsers use the Web Share API with files when available, otherwise download the file.
 */
export async function shareImage(blob: Blob, filename: string, text: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  if (isNative()) {
    const [{ Filesystem, Directory }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')])
    const data = await new Promise<string>((resolve, reject) => {
      const r = new FileReader()
      r.onload = () => resolve(String(r.result).split(',')[1] ?? '')
      r.onerror = () => reject(r.error)
      r.readAsDataURL(blob)
    })
    const { uri } = await Filesystem.writeFile({ path: filename, data, directory: Directory.Cache })
    try {
      await Share.share({ title: 'BrahmiLens', text, files: [uri], dialogTitle: 'Share or save' })
      return 'shared'
    } catch {
      return 'cancelled'
    }
  }
  const file = new File([blob], filename, { type: blob.type })
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'BrahmiLens', text })
      return 'shared'
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled'
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
  return 'downloaded'
}
