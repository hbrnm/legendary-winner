import Image from "next/image";

/** Emblema Cămara; numele accesibil este dat de textul alăturat. */
export function BrandMark({ size = 48 }: { size?: number }) {
  return (
    <Image
      src="/brand/camara-monogram.svg"
      width={size}
      height={size}
      alt=""
      className="shrink-0"
    />
  );
}
