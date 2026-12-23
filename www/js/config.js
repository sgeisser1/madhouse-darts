// The Supabase project every device talks to. The publishable key is safe to ship.
export const CONFIG = {
  url: 'https://ebdhqhsmquuoawtbkjuj.supabase.co',
  key: 'sb_publishable_JMePAwfv-yid5c8xFI1mBg_RG5WdO9e',
};
export const BUILD = 62;   // the one version number: android/app/build.gradle reads it as versionCode
export const REPO = 'sgeisser1/madhouse-darts';
export const CHANNEL = 'apk';   // release.yml builds the Play Store bundle with 'play': no update banner there
export const SITE = 'https://sgeisser1.github.io/madhouse-darts/';    // public pages (privacy policy, account deletion), e.g. https://<user>.github.io/madhouse-darts/
export const STORE = 'https://play.google.com/store/apps/details?id=app.madhouse.darts';
