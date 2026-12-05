import gsap from "gsap";
import { sceneWeights } from "../../../animations/scenes";
import { animations as avatarAnimations } from "../avatar/animations";
import { leftDesktop as avatarLeftDesktop } from "../avatar/left-desktop";
import { playSound } from "../../../features/sounds/utils/sounds";
import { setLeftMonitorMessage, setRightMonitorScroll } from "./monitors";

let messageTween: gsap.core.Tween | null = null;
let scrollInterval: gsap.core.Tween | null = null;

const state = {
  scrollDepth: 0,
  messageIntensity: 0,
};

const init = () => {
  startScrollInterval();
};

const startScrollInterval = () => {
  if (scrollInterval) scrollInterval.kill();

  scrollInterval = gsap.delayedCall(Math.random() * 2 + 3, () => {
    startScrollInterval();

    if (sceneWeights.hero < 0.95) return;

    const idleAction = avatarAnimations.actions.get("desktop-idle");
    if (!idleAction || idleAction.weight < 0.95) return;

    const isAtLeftDesktop = avatarLeftDesktop.getIsActive();
    if (isAtLeftDesktop) return;

    scroll();

    //double scroll
    if (Math.random() <= 0.33) {
      gsap.delayedCall(0.6, () => {
        if (sceneWeights.hero < 0.2) return;
        if (!idleAction || idleAction.weight < 0.95) return;
        scroll();
      });
    }
  });
};

const scroll = () => {
  const scrollDepth = Math.random() * 0.65;

  gsap.to(state, {
    scrollDepth,
    duration: 1,
    onUpdate: () => setRightMonitorScroll(state.scrollDepth),
  });

  playSound("mouseWheel");
};

const showMessage = () => {
  if (messageTween) messageTween.kill();
  messageTween = gsap.fromTo(
    state,
    { messageIntensity: 1 },
    {
      messageIntensity: 0,
      duration: 1,
      delay: 2,
      onUpdate: () => setLeftMonitorMessage(state.messageIntensity),
    },
  );
};

const destroy = () => {
  scrollInterval?.kill();
  scrollInterval = null;
  messageTween?.kill();
  messageTween = null;
  state.scrollDepth = 0;
  state.messageIntensity = 0;
  setRightMonitorScroll(0);
  setLeftMonitorMessage(0);
};

export const desktops = { init, destroy, scroll, showMessage };
