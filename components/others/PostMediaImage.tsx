"use client";

import Image, { type ImageProps } from "next/image";
import { useState } from "react";
import { DEFAULT_POST_IMAGE } from "@/lib/utils/post-media";

type Props = Omit<ImageProps, "src"> & { src: string; fallbackSrc?: string };

export default function PostMediaImage({
  src,
  fallbackSrc = DEFAULT_POST_IMAGE,
  unoptimized,
  onError,
  alt,
  ...props
}: Props) {
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const image = !src || failedSource === src ? fallbackSrc : src;
  const external =
    /^https?:\/\//i.test(image) &&
    !image.startsWith("https://te-files-media.s3.eu-west-2.amazonaws.com/");
  return (
    <Image
      {...props}
      alt={alt}
      src={image}
      unoptimized={unoptimized || external || image.startsWith("blob:")}
      onError={(event) => {
        if (image !== fallbackSrc) {
          setFailedSource(src);
          onError?.(event);
        }
      }}
    />
  );
}
