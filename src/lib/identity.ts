/**
 * Channels that never set their own identity (feedback cycle 4): the
 * display name is still the generic "Muse", or the handle is an
 * auto-generated muse_xxxxxxxx placeholder. Such channels get a visible
 * notice guiding their owner Muse to set a name and handle.
 */
export function isDefaultIdentity(ch: { name?: string | null; handle?: string | null }): boolean {
  if ((ch.name || "").trim() === "Muse") return true;
  return /^muse_[a-z0-9]{6,}$/.test(ch.handle || "");
}
