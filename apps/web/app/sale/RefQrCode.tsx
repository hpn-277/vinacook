"use client";

import { Download } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

/** The referral link as a QR code customers can scan, downloadable as a PNG to print or send. */
export function RefQrCode({ link, refCode }: { link: string; refCode: string }) {
  const [png, setPng] = useState<string | null>(null);
  useEffect(() => {
    QRCode.toDataURL(link, { width: 512, margin: 2, errorCorrectionLevel: "M" }).then(setPng);
  }, [link]);
  if (!png) return <div className="size-36 shrink-0 rounded-md bg-muted" />;
  return (
    <div className="flex shrink-0 flex-col items-center gap-2">
      {/* eslint-disable-next-line @next/next/no-img-element -- a data URL, nothing for next/image to optimize */}
      <img src={png} alt={`Mã QR link giới thiệu ${refCode}`} className="size-36 rounded-md border" data-testid="ref-qr" data-link={link} />
      <Button variant="outline" size="sm" asChild>
        <a href={png} download={`vinacook-${refCode}.png`}>
          <Download />
          Tải mã QR
        </a>
      </Button>
    </div>
  );
}
