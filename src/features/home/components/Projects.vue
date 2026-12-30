<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from "vue";
import gsap from "gsap";
import { previews } from "../../../content/projects/previews";
import { locale } from "../../../i18n/store";
import PreviewCard from "../../projects/components/PreviewCard.vue";
import KineticTitle from "./KineticTitle.vue";
import NotchSection from "../../../components/NotchSection.vue";
import Link from "../../../components/Link.vue";
import { t } from "../../../i18n/utils/translate";
import { isFeatureEnabled } from "../../../utils/features";
import { social } from "../../../content/social";

import type { ProjectPreview } from "../../../content/types";

interface CarouselItem {
  id: string;
  preview?: ProjectPreview;
  title: string;
  description: string;
}

const loadedPreviews = ref<ProjectPreview[] | null>(null);
const sectionRef = ref<HTMLElement | null>(null);
const wheelPos = ref(0);
const isDragging = ref(false);
const isPaused = ref(false);
const isSectionVisible = ref(false);
const viewportWidth = ref(typeof window !== "undefined" ? window.innerWidth : 1280);

const AUTO_SCROLL_INTERVAL = 2000;
let wheelTween: gsap.core.Tween | null = null;
let autoScrollTimer: number | null = null;
let sectionObserver: IntersectionObserver | null = null;
let reducedMotion = false;
const dragState = {
  active: false,
  startX: 0,
  startWheelPos: 0,
  moved: false,
};

const emit = defineEmits<{
  (e: "loaded", previews: ProjectPreview[]): void;
}>();

const items = computed<CarouselItem[]>(() => {
  const list: CarouselItem[] = (loadedPreviews.value ?? []).map((preview) => ({
    id: preview.slug,
    preview,
    title: preview.title,
    description: preview.description,
  }));

  if (isFeatureEnabled("startProject")) {
    list.push({
      id: "start-project",
      preview: undefined,
      title: t("start-a-new-project"),
      description: t("get-in-touch"),
    });
  }

  return list;
});

const totalItems = computed(() => items.value.length);

const activeIndex = computed(() => {
  const count = totalItems.value;
  if (count === 0) return 0;
  return ((Math.round(wheelPos.value) % count) + count) % count;
});

const activeItem = computed(() => items.value[activeIndex.value] ?? null);

const formattedCounter = computed(() => {
  if (totalItems.value === 0) return "00 / 00";
  const current = String(activeIndex.value + 1).padStart(2, "0");
  const total = String(totalItems.value).padStart(2, "0");
  return `${current} / ${total}`;
});

// Responsive geometry for the circular fan arc
const arcConfig = computed(() => {
  const w = viewportWidth.value;
  if (w < 640) {
    return { radius: 420, stepAngle: 30, dragPixelsPerCard: 170 };
  }
  if (w < 1024) {
    return { radius: 600, stepAngle: 25, dragPixelsPerCard: 210 };
  }
  return { radius: 760, stepAngle: 22, dragPixelsPerCard: 240 };
});

const getWrappedOffset = (index: number) => {
  const count = totalItems.value;
  if (count === 0) return 0;
  let diff = (index - wheelPos.value) % count;
  if (diff > count / 2) diff -= count;
  if (diff < -count / 2) diff += count;
  return diff;
};

const getCardStyle = (index: number) => {
  const offset = getWrappedOffset(index);
  const { radius, stepAngle } = arcConfig.value;
  const angleDeg = offset * stepAngle;
  const angleRad = (angleDeg * Math.PI) / 180;

  const x = Math.sin(angleRad) * radius;
  const y = (1 - Math.cos(angleRad)) * radius;
  const absOffset = Math.abs(offset);
  const scale = absOffset < 0.05 ? 1.04 : Math.max(0.84, 1.02 - absOffset * 0.06);
  const zIndex = Math.max(1, 30 - Math.round(absOffset * 6));
  const opacity = absOffset > 2.4 ? Math.max(0, 1 - (absOffset - 2.4) * 1.6) : 1;

  return {
    transform: `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) rotate(${angleDeg.toFixed(2)}deg) scale(${scale.toFixed(3)})`,
    zIndex,
    opacity,
    pointerEvents: (opacity < 0.15 ? "none" : "auto") as "none" | "auto",
  };
};

const dialRotation = computed(() => {
  return -(wheelPos.value * arcConfig.value.stepAngle);
});

const animateToPosition = (target: number) => {
  wheelTween?.kill();
  const proxy = { value: wheelPos.value };
  wheelTween = gsap.to(proxy, {
    value: target,
    duration: 0.5,
    ease: "power3.out",
    onUpdate: () => {
      wheelPos.value = proxy.value;
    },
  });
};

const stopAutoScroll = () => {
  if (autoScrollTimer !== null) {
    window.clearInterval(autoScrollTimer);
    autoScrollTimer = null;
  }
};

const startAutoScroll = () => {
  stopAutoScroll();
  if (reducedMotion) return;
  autoScrollTimer = window.setInterval(() => {
    if (isPaused.value || dragState.active || !isSectionVisible.value || totalItems.value <= 1) {
      return;
    }
    step(1, false);
  }, AUTO_SCROLL_INTERVAL);
};

const step = (delta: number, resetTimer = true) => {
  if (totalItems.value === 0) return;
  const target = Math.round(wheelPos.value) + delta;
  animateToPosition(target);
  if (resetTimer) startAutoScroll();
};

const selectIndex = (index: number) => {
  if (dragState.moved) return;
  const offset = getWrappedOffset(index);
  if (Math.abs(offset) < 0.05) return;
  animateToPosition(wheelPos.value + offset);
  startAutoScroll();
};

const handlePointerDown = (event: PointerEvent) => {
  if (event.button !== 0 && event.pointerType === "mouse") return;
  wheelTween?.kill();
  dragState.active = true;
  dragState.startX = event.clientX;
  dragState.startWheelPos = wheelPos.value;
  dragState.moved = false;
  isDragging.value = false;
};

const handlePointerMove = (event: PointerEvent) => {
  if (!dragState.active) return;
  const dx = event.clientX - dragState.startX;
  if (Math.abs(dx) > 6) {
    dragState.moved = true;
    isDragging.value = true;
  }
  if (!dragState.moved) return;
  wheelPos.value = dragState.startWheelPos - dx / arcConfig.value.dragPixelsPerCard;
};

const handlePointerUp = () => {
  if (!dragState.active) return;
  dragState.active = false;
  if (dragState.moved) {
    animateToPosition(Math.round(wheelPos.value));
    startAutoScroll();
    // Reset moved flag after click event phase completes
    window.setTimeout(() => {
      dragState.moved = false;
      isDragging.value = false;
    }, 50);
  } else {
    isDragging.value = false;
  }
};

const handleStageClickCapture = (event: MouseEvent) => {
  if (dragState.moved) {
    event.preventDefault();
    event.stopPropagation();
  }
};

const handleKeyDown = (event: KeyboardEvent) => {
  if (event.key === "ArrowLeft") {
    event.preventDefault();
    step(-1);
  } else if (event.key === "ArrowRight") {
    event.preventDefault();
    step(1);
  }
};

const handleResize = () => {
  viewportWidth.value = window.innerWidth;
};

const loadPreviews = async () => {
  if (!locale.value) return;
  const func = previews[locale.value as keyof typeof previews];
  if (!func) return;
  const module = await func();
  loadedPreviews.value = module.default;
  emit("loaded", module.default);
};

watch(locale, loadPreviews);

onMounted(() => {
  reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  loadPreviews();

  if (sectionRef.value) {
    sectionObserver = new IntersectionObserver(
      (entries) => {
        isSectionVisible.value = entries[0]?.isIntersecting ?? false;
      },
      { threshold: 0.15 },
    );
    sectionObserver.observe(sectionRef.value);
  }

  startAutoScroll();
  window.addEventListener("resize", handleResize);
  window.addEventListener("pointermove", handlePointerMove);
  window.addEventListener("pointerup", handlePointerUp);
  window.addEventListener("pointercancel", handlePointerUp);
});

onUnmounted(() => {
  wheelTween?.kill();
  stopAutoScroll();
  sectionObserver?.disconnect();
  sectionObserver = null;
  window.removeEventListener("resize", handleResize);
  window.removeEventListener("pointermove", handlePointerMove);
  window.removeEventListener("pointerup", handlePointerUp);
  window.removeEventListener("pointercancel", handlePointerUp);
});
</script>

<template>
  <section
    ref="sectionRef"
    class="projects"
    :class="{ 'projects-dragging': isDragging }"
    tabindex="0"
    @keydown="handleKeyDown"
  >
    <NotchSection class="projects-notch-start" />
    <NotchSection class="projects-notch-end" />

    <div class="projects-header">
      <div class="projects-accent-bar" aria-hidden="true" />

      <div class="projects-header-center">
        <div class="projects-title">
          <KineticTitle :text="t('projects')" />
        </div>
      </div>

      <div class="projects-crosshairs projects-crosshairs-bottom">
        <span aria-hidden="true"></span>
        <span class="projects-meta-label">{{ formattedCounter }}</span>
        <span aria-hidden="true"></span>
        <span class="projects-meta-label">{{ t("job-title") }}</span>
        <span aria-hidden="true"></span>
      </div>
    </div>

    <!-- Radial Card Fan Carousel -->
    <div class="projects-stage" @pointerdown="handlePointerDown" @click.capture="handleStageClickCapture">
      <div class="projects-arc">
        <div
          v-for="(item, idx) in items"
          :key="item.id"
          class="projects-card-slot"
          :style="getCardStyle(idx)"
          @mouseenter="isPaused = true"
          @mouseleave="isPaused = false"
        >
          <PreviewCard
            :preview="item.preview"
            :index="idx"
            :isActive="idx === activeIndex"
            @select="selectIndex(idx)"
          />
        </div>
      </div>

      <div class="projects-dial" v-if="activeItem">
        <div class="projects-dial-ring" :style="{ transform: `rotate(${dialRotation}deg)` }" aria-hidden="true">
          <svg class="projects-dial-svg" viewBox="0 0 320 320">
            <defs>
              <path id="projects-dial-text-path" d="M 160, 160 m -124, 0 a 124,124 0 1,1 248,0 a 124,124 0 1,1 -248,0" />
            </defs>
            <circle
              cx="160"
              cy="160"
              r="150"
              fill="none"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-dasharray="4 9"
              opacity="0.32"
            />
            <text class="projects-dial-ring-text">
              <textPath href="#projects-dial-text-path" startOffset="0%">
                PORTFOLIO • PROJECTS • PORTFOLIO • PROJECTS • PORTFOLIO • PROJECTS • PORTFOLIO • PROJECTS • PORTFOLIO •
              </textPath>
            </text>
          </svg>
        </div>

        <div class="projects-dial-info">
          <span class="projects-dial-pointer" aria-hidden="true">▲</span>
          <Transition name="dial-label" mode="out-in">
            <div class="projects-dial-copy" :key="activeItem.id">
              <h3 class="projects-dial-title">{{ activeItem.title }}</h3>
              <p class="projects-dial-desc">{{ activeItem.description }}</p>
            </div>
          </Transition>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped lang="scss">
.projects {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  position: relative;
  width: 100%;
  background-color: var(--color-beige-400);
  min-height: calc(var(--lvh) * 100 + var(--radius-xxl));
  padding-top: 56px;
  padding-bottom: 0;
  overflow: hidden;
  outline: none;

  @include mixins.mq("md") {
    padding-top: 72px;
  }

  &-dragging {
    cursor: grabbing;
    user-select: none;
  }

  &-notch {
    &-start {
      position: absolute;
      top: 0;
      left: 0;
      transform: translateY(-100%);
      color: var(--color-beige-400);
      --icon-color: var(--color-beige-400);
    }

    &-end {
      position: absolute;
      bottom: 0;
      left: 0;
      color: var(--color-beige-600);
      --icon-color: var(--color-beige-600);
      z-index: 40;
      pointer-events: none;
    }
  }

  /* ---- Editorial Header ---- */
  &-header {
    position: relative;
    width: 100%;
    max-width: 1180px;
    padding: 20px var(--space-outer) 16px;
    padding: 8px var(--space-outer) 12px;
    display: flex;
    flex-direction: column;
    gap: 24px;
    gap: 16px;
    z-index: 5;

    @include mixins.mq("md") {
      padding: 28px var(--space-xl) 20px;
      gap: 32px;
      padding: 12px var(--space-xl) 16px;
      gap: 20px;
    }
  }

  &-accent-bar {
    position: absolute;
    top: 8px;
    bottom: 8px;
    left: 50%;
    width: 110px;
    transform: translateX(-50%);
    background-color: var(--color-orange-400);
    opacity: 0.9;
    border-radius: 4px;
    z-index: -1;
    pointer-events: none;

    @include mixins.mq("md") {
      width: 156px;
    }
  }

  &-crosshairs {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-family: "ProFontWindows", monospace;
    font-size: 13px;
    color: rgba(45, 42, 36, 0.38);
    user-select: none;
  }

  &-meta-label {
    font-family: "ProFontWindows", monospace;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: var(--color-text-400);

    @include mixins.mq("md") {
      font-size: 12px;
    }
  }

  &-header-center {
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 8px 0;
  }

  &-title {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
  }

  /* ---- Radial Fan Stage ---- */
  &-stage {
    position: relative;
    width: 100%;
    height: 500px;
    margin-top: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    cursor: grab;
    touch-action: pan-y;

    @include mixins.mq("md") {
      height: 560px;
      margin-top: 0;
    }

    @include mixins.mq("xl") {
      height: 600px;
    }
  }

  &-arc {
    position: relative;
    width: 100%;
    height: 360px;
    display: flex;
    justify-content: center;
    align-items: flex-start;
    padding-top: 0;
    margin-top: -16px;
    z-index: 10;

    @include mixins.mq("md") {
      height: 400px;
      padding-top: 0;
      margin-top: -24px;
    }
  }

  &-card-slot {
    position: absolute;
    top: 0;
    width: 210px;
    height: 276px;
    transform-origin: center center;
    will-change: transform, opacity;

    @include mixins.mq("sm") {
      width: 228px;
      height: 300px;
    }

    @include mixins.mq("md") {
      top: 0;
      width: 248px;
      height: 326px;
    }

    @include mixins.mq("xl") {
      width: 268px;
      height: 352px;
    }
  }

  /* ---- Bottom Circular Dial ---- */
  &-dial {
    position: absolute;
    bottom: -118px;
    left: 50%;
    transform: translateX(-50%);
    width: 290px;
    height: 290px;
    display: flex;
    align-items: flex-start;
    justify-content: center;
    z-index: 25;
    pointer-events: none;

    @include mixins.mq("md") {
      bottom: -124px;
      width: 320px;
      height: 320px;
    }

    &-ring {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      will-change: transform;
    }

    &-svg {
      width: 100%;
      height: 100%;
      color: var(--color-text-400);
      animation: projects-dial-spin 22s linear infinite;
      will-change: transform;

      @media (prefers-reduced-motion: reduce) {
        animation: none;
      }
    }

    &-ring-text {
      font-family: "ProFontWindows", monospace;
      font-size: 10.5px;
      font-weight: 700;
      letter-spacing: 0.24em;
      fill: rgba(45, 42, 36, 0.34);
    }

    &-info {
      position: relative;
      z-index: 2;
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      padding-top: 76px;
      max-width: 195px;
      pointer-events: auto;

      @include mixins.mq("md") {
        padding-top: 88px;
        max-width: 215px;
      }
    }

    &-pointer {
      font-size: 10px;
      line-height: 1;
      color: var(--color-text-400);
      margin-bottom: 6px;
    }

    &-copy {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 3px;
    }

    &-title {
      font-size: 16px;
      font-weight: 900;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--color-text-400);
      line-height: 1.15;

      @include mixins.mq("md") {
        font-size: 18px;
      }
    }

    &-desc {
      font-size: 12px;
      font-weight: 500;
      color: var(--color-text-300);
      line-height: 1.3;
      max-width: 185px;
    }

    &-link {
      margin-top: 6px;
      font-family: "ProFontWindows", monospace;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--color-orange-400);
      text-decoration: none;
      transition:
        opacity 0.2s ease,
        transform 0.2s ease;

      @include mixins.hover {
        &:hover {
          opacity: 0.8;
          transform: translateX(2px);
        }
      }
    }
  }
}

@keyframes projects-dial-spin {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(-360deg);
  }
}

.dial-label-enter-active,
.dial-label-leave-active {
  transition:
    opacity 0.22s ease,
    transform 0.22s var(--ease-power2-out);
}

.dial-label-enter-from {
  opacity: 0;
  transform: translateY(6px);
}

.dial-label-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}
</style>
