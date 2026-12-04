import Image from "next/image";

export function CamaraMonogram({ size = 48, className = "" }: { size?: number; className?: string }) {
  return (
    <Image
      src="/brand/camara-monogram.svg"
      width={size}
      height={size}
      alt=""
      className={`shrink-0 ${className}`}
    />
  );
}
