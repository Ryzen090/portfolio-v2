<script setup lang="ts">
import { computed, onBeforeUpdate, onMounted, onUnmounted, ref } from "vue";
import gsap from "gsap";

const props = withDefaults(
  defineProps<{
    text: string;
    waveWidth?: number;
    cycleDuration?: number;
  }>(),
  {
    waveWidth: 0.3, // 30% of the word active in the wave at once
    cycleDuration: 2.4, // seconds per left-to-right flip wave
  },
);

const rootRef = ref<HTMLElement | null>(null);
const cylinderRefs = ref<HTMLElement[]>([]);
const isVisible = ref(true);

let elapsed = 0;
let observer: IntersectionObserver | null = null;
let reducedMotion = false;

const chars = computed(() => Array.from(props.text.toUpperCase()));

const setCylinderRef = (el: unknown, index: number) => {
  if (el instanceof HTMLElement) {
    cylinderRefs.value[index] = el;
  }
};

onBeforeUpdate(() => {
  cylinderRefs.value = [];
});

const updateTransforms = () => {
  const els = cylinderRefs.value;
  const count = els.length;
  if (count === 0) return;

  const waveWidth = props.waveWidth;
  const stepIndex = Math.floor(elapsed / props.cycleDuration);
  const localT = (elapsed % props.cycleDuration) / props.cycleDuration;
  const head = localT * (1 + waveWidth);

  for (let i = 0; i < count; i++) {
    const el = els[i];
    if (!el) continue;

    const u = count > 1 ? i / (count - 1) : 0;
    const raw = (head - u) / waveWidth;
    const p = raw <= 0 ? 0 : raw >= 1 ? 1 : raw;
    const eased = 0.5 - 0.5 * Math.cos(Math.PI * p);

    const charAngle = (stepIndex + eased) * 90;
    const active = Math.sin(Math.PI * p);
    const waveY = active * 5;
    const tiltZ = active * -4;

    el.style.transform = `translate3d(0, ${waveY.toFixed(2)}px, 0) rotateZ(${tiltZ.toFixed(2)}deg) rotateX(${(-charAngle).toFixed(2)}deg)`;
  }
};

const tick = (_time: number, deltaTime: number) => {
  if (!isVisible.value || reducedMotion) return;
  const dt = Math.min(deltaTime, 50) / 1000;
  elapsed += dt;
  updateTransforms();
};

onMounted(() => {
  reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // Start with the 30% wave already entering from the left letter
  elapsed = props.cycleDuration * 0.15;
  updateTransforms();

  if (rootRef.value) {
    observer = new IntersectionObserver(
      (entries) => {
        isVisible.value = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 },
    );
    observer.observe(rootRef.value);
  }

  gsap.ticker.add(tick);
});

onUnmounted(() => {
  gsap.ticker.remove(tick);
  observer?.disconnect();
  observer = null;
});
</script>

<template>
  <h2 ref="rootRef" class="kinetic-title" :aria-label="props.text">
    <span
      v-for="(char, index) in chars"
      :key="`${index}-${char}`"
      class="kinetic-char"
      aria-hidden="true"
    >
      <span class="kinetic-char-spacer">{{ char === " " ? "\u00A0" : char }}</span>
      <span
        class="kinetic-char-cylinder"
        :ref="(el) => setCylinderRef(el, index)"
      >
        <span class="kinetic-face kinetic-face-0 kinetic-face-filled">
          {{ char === " " ? "\u00A0" : char }}
        </span>
        <span class="kinetic-face kinetic-face-1 kinetic-face-outline">
          {{ char === " " ? "\u00A0" : char }}
        </span>
        <span class="kinetic-face kinetic-face-2 kinetic-face-filled">
          {{ char === " " ? "\u00A0" : char }}
        </span>
        <span class="kinetic-face kinetic-face-3 kinetic-face-outline">
          {{ char === " " ? "\u00A0" : char }}
        </span>
      </span>
    </span>
  </h2>
</template>

<style scoped lang="scss">
.kinetic-title {
  --depth: 0.37em;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-weight: 900;
  font-size: clamp(44px, 9.2vw, 108px);
  line-height: 1;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  user-select: none;
  perspective: 900px;
  padding: 0.14em 0;
}

.kinetic-char {
  position: relative;
  display: inline-block;
  transform-style: preserve-3d;
  padding: 0 0.015em;
}

.kinetic-char-spacer {
  display: block;
  visibility: hidden;
  pointer-events: none;
}

.kinetic-char-cylinder {
  position: absolute;
  inset: 0;
  transform-style: preserve-3d;
  transform-origin: center center;
  will-change: transform;
}

.kinetic-face {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  backface-visibility: hidden;
  -webkit-backface-visibility: hidden;
  line-height: 1;

  &-filled {
    color: var(--color-text-400);
  }

  &-outline {
    color: transparent;
    -webkit-text-stroke: 1.8px var(--color-text-400);

    @include mixins.mq("md") {
      -webkit-text-stroke: 2.2px var(--color-text-400);
    }
  }

  &-0 {
    transform: rotateX(0deg) translateZ(var(--depth));
  }

  &-1 {
    transform: rotateX(90deg) translateZ(var(--depth));
  }

  &-2 {
    transform: rotateX(180deg) translateZ(var(--depth));
  }

  &-3 {
    transform: rotateX(270deg) translateZ(var(--depth));
  }
}
</style>
