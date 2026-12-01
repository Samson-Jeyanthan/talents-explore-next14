"use client";

import { useCallback, useState, useRef, useEffect } from "react";
import {
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogClose,
} from "@/components/ui/dialog";
import { TCropImgModalProps } from "@/types/utils.types";
import Cropper from "react-easy-crop";
import { IoMdClose } from "react-icons/io";
import { Slider } from "@/components/ui/slider";
import { Button } from "../ui/button";
import { FaMinus, FaPlus } from "react-icons/fa";
import getCroppedImg from "@/lib/utils/getCroppedImg";
import { RatioOptions } from "@/constants";

const coverFormats = [
  { id: "cover", label: "Cover", aspect: 6.8 / 2 },
  { id: "16:9", label: "16:9", aspect: 16 / 9 },
  { id: "4:3", label: "4:3", aspect: 4 / 3 },
  { id: "3:2", label: "3:2", aspect: 3 / 2 },
  { id: "1:1", label: "1:1", aspect: 1 },
  { id: "3:4", label: "3:4", aspect: 3 / 4 },
  { id: "2:3", label: "2:3", aspect: 2 / 3 },
  { id: "original", label: "Original", aspect: null },
];

const CropImg = ({
  modalFor,
  media,
  handleCropComplete,
  handleRatioChange,
  setIsRatio,
  isRatio,
  isValues,
}: TCropImgModalProps) => {
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [coverFormat, setCoverFormat] = useState("cover");
  const [originalAspect, setOriginalAspect] = useState<number | null>(null);
  const maxZoom = modalFor === "post" ? 4.6 : 10;
  const busy = useRef(false);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);

  const zoomOut = () => {
    setZoom(Math.max(1, zoom - 0.5));
  };

  const zoomIn = () => {
    setZoom(Math.min(maxZoom, zoom + 0.5));
  };

  const changeCoverFormat = (id: string) => {
    if (busy.current || id === coverFormat) return;
    setCoverFormat(id);
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setCroppedAreaPixels(null);
    setError("");
  };

  // selecting the area pixels to be crop
  const onCropComplete = useCallback(
    (croppedArea: any, croppedAreaPixels: any) => {
      setCroppedAreaPixels(croppedAreaPixels);
    },
    [],
  );

  // function for cropping the pixels of selected image's area
  const getCroppedImage = useCallback(
    async (show: string) => {
      if (busy.current || !croppedAreaPixels) return;
      busy.current = true;
      setPending(true);
      setError("");
      try {
        const img: any = await getCroppedImg(media, croppedAreaPixels);
        if (!img?.croppedData) throw new Error("Unable to crop this image.");
        if (!active.current) {
          URL.revokeObjectURL(img.croppedPrev);
          return;
        }

        if (show) {
          setZoom(1);
          setCrop({ x: 0, y: 0 });
          handleCropComplete(img);
          // console.log(img, "cropped image---------");
        } else {
          return img;
        }
      } catch (error) {
        if (active.current)
          setError(
            "Unable to crop this image. Try adjusting the crop or choose another image.",
          );
      } finally {
        busy.current = false;
        if (active.current) setPending(false);
      }
    },
    [croppedAreaPixels, handleCropComplete, media],
  );

  return (
    <DialogContent
      className="flex max-h-[90dvh] flex-col gap-0 overflow-y-auto rounded-2xl border-none bg-dark-250 p-0"
      aria-describedby={undefined}
      onEscapeKeyDown={(event) => {
        if (busy.current) event.preventDefault();
      }}
      onInteractOutside={(event) => {
        if (busy.current) event.preventDefault();
      }}
    >
      <DialogHeader className="flex w-full flex-row items-center justify-between p-2 px-4">
        <DialogTitle className="font-medium text-light-900">
          {modalFor === "cover" && "Set Cover Photo"}
          {modalFor === "profile" && "Set Profile Photo"}
          {modalFor === "post" && "Adjust & Crop Photo for Post"}
        </DialogTitle>
        <div className="flex-center relative pb-2">
          <DialogClose
            disabled={pending}
            className="flex-center text-[1.5rem] text-light-900"
          >
            <IoMdClose />
          </DialogClose>
        </div>
      </DialogHeader>

      <div className="flex-center relative mx-4 mb-4 h-[min(350px,40vh)] min-h-[160px] shrink-0 border-none">
        {modalFor === "cover" && (
          <Cropper
            key={coverFormat}
            image={media.preview}
            crop={crop}
            zoom={zoom}
            aspect={
              coverFormats.find((format) => format.id === coverFormat)
                ?.aspect ??
              originalAspect ??
              6.8 / 2
            }
            minZoom={1}
            maxZoom={maxZoom}
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onCropComplete={onCropComplete}
            onMediaLoaded={(res: any) => {
              if (res.naturalWidth > 0 && res.naturalHeight > 0)
                setOriginalAspect(res.naturalWidth / res.naturalHeight);
            }}
          />
        )}
        {modalFor === "profile" && (
          <Cropper
            image={media.preview}
            crop={crop}
            zoom={zoom}
            cropShape="round"
            aspect={1}
            minZoom={1}
            maxZoom={maxZoom}
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onCropComplete={onCropComplete}
            onMediaLoaded={(res: any) => {
              console.log(res);
            }}
          />
        )}
        {modalFor === "post" && (
          <Cropper
            image={media.preview}
            crop={crop}
            zoom={zoom}
            aspect={
              isRatio.is16to9
                ? 16 / 11
                : isRatio.is4to3
                  ? 4 / 3
                  : isRatio.is3to2
                    ? 3 / 2
                    : isRatio.is1to1
                      ? 1 / 1
                      : isRatio.is3to4
                        ? 3.6 / 4.495
                        : isRatio.is2to3
                          ? 2 / 3
                          : 3.6 / 4.495
            }
            cropShape="rect"
            onCropChange={setCrop}
            onCropComplete={onCropComplete}
            onZoomChange={setZoom}
            showGrid={true}
            maxZoom={4.6}
            minZoom={1}
          />
        )}
      </div>
      <div className="flex-center w-full gap-2 p-4 pt-2">
        <button
          type="button"
          aria-label="Zoom out"
          disabled={pending || zoom <= 1}
          className="cursor-pointer rounded-[1px] bg-dark-300 p-[3px] text-base text-light-900 hover:bg-dark-400"
          onClick={zoomOut}
        >
          <FaMinus />
        </button>
        <Slider
          min={1}
          max={maxZoom}
          step={0.1}
          value={[zoom]}
          disabled={pending}
          onValueChange={(value) => setZoom(value[0])}
          className="h-1 bg-dark-400"
        />
        <button
          type="button"
          aria-label="Zoom in"
          disabled={pending || zoom >= maxZoom}
          className="cursor-pointer rounded-[1px] bg-dark-300 p-[3px] text-base text-light-900 hover:bg-dark-400"
          onClick={zoomIn}
        >
          <FaPlus />
        </button>
      </div>

      {modalFor === "cover" && (
        <div className="px-4 pb-2">
          <p className="mb-2 text-sm font-medium text-light-900">Crop format</p>
          <div
            role="group"
            aria-label="Cover photo format"
            className="flex flex-wrap gap-2"
          >
            {coverFormats.map((format) => (
              <button
                key={format.id}
                type="button"
                aria-pressed={coverFormat === format.id}
                disabled={
                  pending || (format.id === "original" && !originalAspect)
                }
                onClick={() => changeCoverFormat(format.id)}
                className={`min-h-10 rounded-lg border px-3 text-sm font-medium disabled:opacity-50 ${coverFormat === format.id ? "border-primary-500 bg-primary-500/10 text-primary-500" : "border-dark-400 bg-dark-300 text-light-900 hover:border-primary-500"}`}
              >
                {format.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex-center w-full">
        {modalFor === "post" && !isValues && (
          <div className="flex-center my-3 w-max rounded-md bg-dark-300">
            {RatioOptions.map((item: any, index: number) => (
              <div
                key={index}
                onClick={() => handleRatioChange?.(item.num)}
                className={`
                 ${
                   index === 0
                     ? "rounded-l-lg border"
                     : `${
                         index === RatioOptions.length - 1
                           ? "rounded-r-lg border-y border-r"
                           : "border-y border-r"
                       }`
                 }
                     cursor-pointer border-light-850 p-[5px] px-3 text-center text-sm text-light-850 hover:bg-light-850  hover:text-dark-100`}
              >
                {item.text}
              </div>
            ))}
          </div>
        )}
      </div>

      <footer className="flex w-full justify-end p-4">
        {error ? (
          <p
            role="alert"
            className="mr-3 text-sm text-red-700 dark:text-red-300"
          >
            {error}
          </p>
        ) : null}
        <Button
          type="button"
          disabled={pending || !croppedAreaPixels}
          onClick={() => getCroppedImage("show")}
          className="shad-btn_primary-200"
        >
          {pending ? "Cropping..." : "Done"}
        </Button>
      </footer>
    </DialogContent>
  );
};

export default CropImg;
