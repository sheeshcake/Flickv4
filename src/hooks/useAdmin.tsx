import { useEffect, useSyncExternalStore } from 'react';
import { AdminService, type AdminFlags } from '@/src/services/AdminService';

let loadStarted = false;
const DEFAULT_FLAG: AdminFlags = {
  downloadsEnabled: false,
  sportsEnabled: true,
  profileCreationEnabled: true,
  partyEnabled: true,
};

/** Reactive view of the device-wide admin settings. */
export const useAdmin = () => {
  useEffect(() => {
    if (loadStarted) return;
    loadStarted = true;
    void AdminService.load();
  }, []);
  const downloadsEnabled = useSyncExternalStore(
    AdminService.subscribe,
    AdminService.isDownloadsEnabled,
    () => false,
  );
  const flag = (key: keyof AdminFlags) =>
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useSyncExternalStore(AdminService.subscribe, () => AdminService.getFlag(key), () => DEFAULT_FLAG[key]);
  const sportsEnabled = flag('sportsEnabled');
  const profileCreationEnabled = flag('profileCreationEnabled');
  const partyEnabled = flag('partyEnabled');
  const hasPin = useSyncExternalStore(
    AdminService.subscribe,
    AdminService.hasPin,
    () => false,
  );
  return {
    downloadsEnabled,
    sportsEnabled,
    profileCreationEnabled,
    partyEnabled,
    setFlag: AdminService.setFlag,
    hasPin,
    setDownloadsEnabled: AdminService.setDownloadsEnabled,
    verifyPin: AdminService.verifyPin,
    setPin: AdminService.setPin,
  };
};
