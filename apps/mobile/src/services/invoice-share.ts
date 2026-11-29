import * as FileSystem from "expo-file-system";
import * as Sharing from "expo-sharing";
import { Share } from "react-native";

export async function shareInvoiceNative(params: {
  title: string;
  url: string;
  text?: string;
}): Promise<void> {
  const cleanTitle = params.title.trim() || "NexaPOS Invoice";
  const isPdfUrl = /\.pdf(\?|$)/i.test(params.url);

  if (isPdfUrl && FileSystem.cacheDirectory && (await Sharing.isAvailableAsync())) {
    const safeName = cleanTitle.replace(/[^a-z0-9_-]/gi, "_") + ".pdf";
    const localUri = `${FileSystem.cacheDirectory}${safeName}`;
    const downloaded = await FileSystem.downloadAsync(params.url, localUri);
    await Sharing.shareAsync(downloaded.uri, {
      mimeType: "application/pdf",
      dialogTitle: cleanTitle,
    });
    return;
  }

  await Share.share({
    title: cleanTitle,
    message: params.text ? `${params.text}\n${params.url}` : params.url,
    url: params.url,
  });
}
