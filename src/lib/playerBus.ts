"use client";
// Tiny shared bus between the watch-page player and surrounding UI
// (share button reads the current time; timestamp comments request seeks).

let currentTime = 0;

export function setPlayerTime(t: number) { currentTime = t; }
export function getPlayerTime() { return currentTime; }

export const SEEK_EVENT = "mt-player-seek";
export function seekPlayerTo(seconds: number) {
  window.dispatchEvent(new CustomEvent(SEEK_EVENT, { detail: { seconds } }));
}
