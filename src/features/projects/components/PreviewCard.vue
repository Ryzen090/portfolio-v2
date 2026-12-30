<script setup lang="ts">
import Link from "../../../components/Link.vue";
import ArrowRightLong from "../../../components/icons/ArrowRightLong.vue";
import ButtonRound from "../../../components/ButtonRound.vue";
import { t } from "../../../i18n/utils/translate";
import { social } from "../../../content/social";
import Plus from "../../../components/icons/Plus.vue";

import type { ProjectPreview } from "../../../content/types";

const props = withDefaults(
  defineProps<{
    preview?: ProjectPreview;
    index?: number;
    isActive?: boolean;
  }>(),
  {
    index: 0,
    isActive: false,
  },
);

const emit = defineEmits<{
  (e: "select"): void;
}>();

const formattedIndex = (i: number) => String(i + 1).padStart(2, "0");

const handleInactiveClick = (event: MouseEvent) => {
  if (!props.isActive) {
    event.preventDefault();
    event.stopPropagation();
    emit("select");
  }
};
</script>

<template>
  <Link
    v-if="props.preview"
    class="preview-card children-unclickable"
    :class="{ 'preview-card-active': props.isActive }"
    :to="`/project/${props.preview.slug}`"
    :aria-label="
      props.isActive
        ? t('switch-to-project', { project: props.preview.title })
        : props.preview.title
    "
    :data-cursor="props.isActive ? 'arrow' : 'circle-black'"
    data-sound="click"
    data-hoversound="hover"
    @click.capture="handleInactiveClick"
    draggable="false"
  >
    <div class="preview-card-frame">
      <img
        :src="props.preview.thumbnail"
        :alt="props.preview.title"
        class="preview-card-image"
        draggable="false"
      />
      <div class="preview-card-scrim" />

      <div class="preview-card-top-bar">
        <span class="preview-card-index">{{ formattedIndex(props.index) }}</span>
        <span class="preview-card-dot" />
      </div>

      <div class="preview-card-footer">
        <div class="preview-card-meta">
          <h3 class="preview-card-title">{{ props.preview.title }}</h3>
          <p class="preview-card-description">{{ props.preview.description }}</p>
        </div>
        <ButtonRound
          v-if="props.isActive"
          class="preview-card-button"
          variant="accent"
          renderAs="div"
        >
          <ArrowRightLong class="preview-card-button-arrow" />
        </ButtonRound>
      </div>
    </div>
  </Link>

  <Link
    v-else
    class="preview-card preview-card-empty children-unclickable"
    :class="{ 'preview-card-active': props.isActive }"
    :data-cursor="props.isActive ? 'arrow-external' : 'circle-black'"
    data-sound="click"
    data-hoversound="hover"
    external
    :href="social[0].url"
    @click.capture="handleInactiveClick"
    draggable="false"
  >
    <div class="preview-card-frame preview-card-frame-empty">
      <div class="preview-card-top-bar">
        <span class="preview-card-index preview-card-index-dark">{{ formattedIndex(props.index) }}</span>
        <span class="preview-card-dot preview-card-dot-dark" />
      </div>

      <div class="preview-card-empty-center">
        <div class="preview-card-empty-badge">
          <Plus class="preview-card-empty-icon" />
        </div>
        <h3 class="preview-card-empty-title">{{ t("start-a-new-project") }}</h3>
      </div>
    </div>
  </Link>
</template>

<style scoped lang="scss">
.preview-card {
  --hover: 0;
  display: block;
  width: 100%;
  height: 100%;
  border-radius: 22px;
  text-decoration: none;
  user-select: none;
  -webkit-user-drag: none;

  @include mixins.hover {
    &:hover {
      --hover: 1;
    }
  }

  &-frame {
    position: relative;
    width: 100%;
    height: 100%;
    border-radius: 22px;
    overflow: hidden;
    background-color: var(--color-beige-500);
    box-shadow:
      0 14px 36px rgba(45, 42, 36, 0.14),
      0 2px 8px rgba(45, 42, 36, 0.08);
    border: 1px solid rgba(45, 42, 36, 0.08);
    transition:
      box-shadow 0.35s var(--ease-power2-out),
      border-color 0.35s var(--ease-power2-out);

    &-empty {
      background: linear-gradient(155deg, var(--color-beige-500) 0%, var(--color-grayscale-400) 100%);
      border: 2px dashed rgba(45, 42, 36, 0.25);
      display: flex;
      flex-direction: column;
      justify-content: center;
      align-items: center;
    }
  }

  &-active &-frame {
    box-shadow:
      0 28px 60px rgba(45, 42, 36, 0.24),
      0 6px 18px rgba(45, 42, 36, 0.12);
    border-color: rgba(45, 42, 36, 0.14);
  }

  &-image {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    transition: transform 0.45s var(--ease-power2-out);
    transform: scale(calc(1 + var(--hover) * 0.05));
    pointer-events: none;
  }

  &-scrim {
    position: absolute;
    inset: 0;
    background: linear-gradient(
      180deg,
      rgba(20, 18, 15, 0.28) 0%,
      rgba(20, 18, 15, 0) 34%,
      rgba(20, 18, 15, 0.12) 60%,
      rgba(20, 18, 15, 0.78) 100%
    );
    pointer-events: none;
    transition: opacity 0.3s ease;
  }

  &-top-bar {
    position: absolute;
    top: 14px;
    left: 16px;
    right: 16px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    z-index: 2;
    pointer-events: none;
  }

  &-index {
    font-family: "ProFontWindows", monospace;
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.12em;
    color: rgba(255, 255, 255, 0.9);
    background: rgba(20, 18, 15, 0.36);
    backdrop-filter: blur(8px);
    padding: 4px 8px;
    border-radius: 999px;

    &-dark {
      color: var(--color-text-400);
      background: rgba(45, 42, 36, 0.08);
      backdrop-filter: none;
    }
  }

  &-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background-color: rgba(255, 255, 255, 0.45);
    transition:
      background-color 0.3s ease,
      transform 0.3s ease;

    &-dark {
      background-color: rgba(45, 42, 36, 0.25);
    }
  }

  &-active &-dot {
    background-color: var(--color-orange-400);
    transform: scale(1.25);
  }

  &-footer {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    padding: 18px 16px 16px;
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 10px;
    z-index: 2;
    pointer-events: none;
  }

  &-meta {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  &-title {
    font-size: 18px;
    font-weight: 800;
    line-height: 1.15;
    color: var(--color-white-400);
    letter-spacing: 0.01em;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;

    @include mixins.mq("md") {
      font-size: 20px;
    }
  }

  &-description {
    font-size: 12px;
    font-weight: 500;
    line-height: 1.3;
    color: rgba(255, 255, 255, 0.78);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;

    @include mixins.mq("md") {
      font-size: 13px;
    }
  }

  &-button {
    flex-shrink: 0;
    width: 38px;
    height: 38px;
    min-width: 38px;
    padding: 0;
    display: flex;
    align-items: center;
    justify-content: center;

    &-arrow {
      width: 18px;
      transition: transform 0.2s var(--ease-power2-out);
      transform: rotate(calc(var(--hover) * -45deg));
    }
  }

  &-empty-center {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 16px;
    padding: 24px;
    text-align: center;
  }

  &-empty-badge {
    width: 64px;
    height: 64px;
    border-radius: 50%;
    background-color: var(--color-beige-400);
    border: 2px solid rgba(45, 42, 36, 0.14);
    display: flex;
    align-items: center;
    justify-content: center;
    transition:
      transform 0.3s var(--ease-power2-out),
      background-color 0.3s ease;
    transform: scale(calc(1 + var(--hover) * 0.08));
  }

  &-active &-empty-badge {
    background-color: var(--color-orange-400);
    border-color: var(--color-orange-400);
  }

  &-empty-icon {
    width: 28px;
    color: var(--color-text-400);
    --icon-color: var(--color-text-400);
    --stroke-width: 3px;
    transition: color 0.3s ease;
  }

  &-active &-empty-icon {
    color: var(--color-white-400);
    --icon-color: var(--color-white-400);
  }

  &-empty-title {
    font-size: 18px;
    font-weight: 800;
    line-height: 1.25;
    color: var(--color-text-400);
    max-width: 160px;
  }
}
</style>
