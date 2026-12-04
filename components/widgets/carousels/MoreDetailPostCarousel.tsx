"use client";

import React, { useEffect, useRef, useState } from "react";
import "@/styles/moreDetailPostCarousel.css";
import type { EmblaOptionsType } from "embla-carousel";
import useEmblaCarousel from "embla-carousel-react";
import {
  NextButton,
  PrevButton,
  usePrevNextButtons,
} from "./EmblaCarouselArrowButtons";
import { useDotButton } from "./EmblaCarouselDotButton";
import Image from "@/components/others/PostMediaImage";
import { useUtils } from "@/context/UtilsProvider";
import { FullScreenIcon } from "@/public/assets/svgs";
import { Dialog } from "@/components/ui/dialog";
import { FullScreenModal } from "@/components/modals";

type Props = {
  slides?: any[];
  options?: EmblaOptionsType;
};

const MoreDetailPostCarousel = ({ slides, options }: Props) => {
  const safeSlides = Array.isArray(slides) ? slides : [];
  const [isFullScreen, setIsFullScreen] = useState(false);
  const videoRefs = useRef<(HTMLVideoElement | null)[]>([]);
  const { setmdSelectedMediaIndex } = useUtils();
  const [emblaRef, emblaApi] = useEmblaCarousel({
    align: "center",
    ...options,
  });
  const { selectedIndex } = useDotButton(emblaApi);
  useEffect(() => {
    videoRefs.current.forEach((video, index) => {
      if (isFullScreen || index !== selectedIndex) video?.pause();
    });
  }, [isFullScreen, selectedIndex]);

  const {
    prevBtnDisabled,
    nextBtnDisabled,
    onPrevButtonClick,
    onNextButtonClick,
  } = usePrevNextButtons(emblaApi);

  useEffect(() => {
    setmdSelectedMediaIndex(selectedIndex);
  }, [selectedIndex, setmdSelectedMediaIndex]);

  const handleFullScreen = () => {
    setIsFullScreen(true);
    const elem = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void>;
      msRequestFullscreen?: () => Promise<void>;
    };

    if (elem.requestFullscreen) {
      elem.requestFullscreen().catch(() => {});
    } else if (elem.webkitRequestFullscreen) {
      /* Safari */
      elem.webkitRequestFullscreen();
    } else if (elem.msRequestFullscreen) {
      /* IE11 */
      elem.msRequestFullscreen();
    }
  };

  const handleMinScreen = () => {
    const doc = document as Document & {
      webkitExitFullscreen?: () => Promise<void>;
      msExitFullscreen?: () => Promise<void>;
    };

    if (doc.fullscreenElement) {
      if (doc.exitFullscreen) {
        doc.exitFullscreen();
      } else if (doc.webkitExitFullscreen) {
        /* Safari */
        doc.webkitExitFullscreen();
      } else if (doc.msExitFullscreen) {
        /* IE11 */
        doc.msExitFullscreen();
      }
    }
    setIsFullScreen(false);
  };

  return (
    <>
      <div
        className="mdp-embla"
        role="region"
        aria-label="Post media"
        aria-roledescription="carousel"
      >
        <div className="mdp-embla__viewport" ref={emblaRef}>
          <div className="mdp-embla__container">
            {safeSlides.map((media, index) => (
              <div className="mdp-embla__slide" key={index}>
                <div className="mdp-embla__media-frame">
                  {media.mediaType === "video" ? (
                    <video
                      ref={(element) => {
                        videoRefs.current[index] = element;
                      }}
                      src={media.url}
                      poster={media.thumbnailUrl || undefined}
                      controls
                      playsInline
                      preload="metadata"
                      className="mdp-embla__slide__number"
                    />
                  ) : (
                    <Image
                      src={media.url}
                      width={1024}
                      height={1024}
                      alt="media"
                      className="mdp-embla__slide__number"
                    />
                  )}
                  {selectedIndex === index && (
                    <button
                      type="button"
                      aria-label="View media in fullscreen"
                      className="absolute right-3 top-3 grid size-[34px] cursor-pointer place-items-center rounded-full bg-dark-200 fill-light-900 pt-[2px]"
                      onClick={handleFullScreen}
                    >
                      <FullScreenIcon width={"17px"} height={"17px"} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="mdp-embla__controls">
          <div className="text-sm text-light-500">
            {safeSlides.length > 0 ? selectedIndex + 1 : 0} /{" "}
            {safeSlides.length}
          </div>
          <div className="mdp-embla__buttons">
            <PrevButton
              aria-label="Previous media"
              onClick={onPrevButtonClick}
              disabled={prevBtnDisabled}
            />
            <NextButton
              aria-label="Next media"
              onClick={onNextButtonClick}
              disabled={nextBtnDisabled}
            />
          </div>
        </div>
      </div>
      <Dialog
        open={isFullScreen}
        onOpenChange={(open) => !open && handleMinScreen()}
      >
        <FullScreenModal
          mediaType={
            safeSlides[selectedIndex]?.mediaType === "video" ? "video" : "image"
          }
          mediaUrl={safeSlides[selectedIndex]?.url}
          onClose={handleMinScreen}
        />
      </Dialog>
    </>
  );
};

export default MoreDetailPostCarousel;

// dot buttons design
/* <div className="embla__dots">
  {scrollSnaps.map((_, index) => (
    <DotButton
      key={index}
      onClick={() => onDotButtonClick(index)}
      className={"embla__dot".concat(
        index === selectedIndex ? " embla__dot--selected" : ""
      )}
    />
  ))}
</div>; */
