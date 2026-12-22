interface Keys {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
}

/** Ctrl, or Cmd on a Mac. */
export const withCtrl = (event: Keys) => event.ctrlKey || event.metaKey;
export const isSave = (event: Keys) => withCtrl(event) && event.key.toLowerCase() === 's';
