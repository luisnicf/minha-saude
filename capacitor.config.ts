import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'br.com.minhasaude.app',
  appName: 'Minha Saúde',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    backgroundColor: '#F8FAFC',
  },
  plugins: {
    LocalNotifications: {
      smallIcon: 'ic_stat_icon_config_sample',
      iconColor: '#0F766E',
    },
  },
};

export default config;