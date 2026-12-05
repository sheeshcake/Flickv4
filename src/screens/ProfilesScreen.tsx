import { useCallback, useState } from 'react';
import { Modal, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Box } from '@/components/ui/box';
import { HStack } from '@/components/ui/hstack';
import { VStack } from '@/components/ui/vstack';
import { Heading } from '@/components/ui/heading';
import { Text } from '@/components/ui/text';
import { Button, ButtonText } from '@/components/ui/button';
import { Input, InputField } from '@/components/ui/input';
import { Focusable } from '@/src/components/Focusable';
import { ConfirmDialog } from '@/src/components/ConfirmDialog';
import { useProfiles, type ProfileDraft } from '@/src/hooks/useProfiles';
import {
  isValidPin,
  MAIN_PROFILE_ID,
  PROFILE_AVATARS,
  PROFILE_COLORS,
  PROFILE_NAME_MAX,
  validateName,
  verifyPin,
  type Profile,
} from '@/src/profiles/profileLogic';
import { TV_FOCUS_BORDER_CLASSNAME } from '@/src/utils/tv';
import type { RootStackScreenProps } from '@/src/navigation/types';
import { useAdmin } from '@/src/hooks/useAdmin';
import { UpdateModal } from '@/src/components/UpdateModal';
import { updateService } from '@/src/services/UpdateService';

const Avatar = ({ profile, size = 96 }: { profile: Pick<Profile, 'color' | 'avatar'>; size?: number }) => (
  <Box
    className="items-center justify-center"
    style={{
      width: size,
      height: size,
      borderRadius: size / 4,
      backgroundColor: profile.color,
    }}
  >
    <Text style={{ fontSize: size * 0.5 }}>{profile.avatar}</Text>
  </Box>
);

/** Create / edit sheet. `profile` is null when adding a new profile. */
const ProfileEditor = ({
  profile,
  others,
  onSave,
  onDelete,
  onClose,
}: {
  profile: Profile | null;
  others: Profile[];
  onSave: (draft: ProfileDraft) => void;
  onDelete?: () => void;
  onClose: () => void;
}) => {
  const [name, setName] = useState(profile?.name ?? '');
  const [color, setColor] = useState<string>(profile?.color ?? PROFILE_COLORS[3]);
  const [avatar, setAvatar] = useState<string>(profile?.avatar ?? PROFILE_AVATARS[1]);
  const [pin, setPin] = useState('');
  const [removePin, setRemovePin] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = () => {
    const problem = validateName(name, others);
    if (problem) return setError(problem);
    if (pin && !isValidPin(pin)) return setError('A PIN must be exactly 4 digits.');
    onSave({ name, color, avatar, pin: pin ? pin : removePin ? null : undefined });
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Box className="flex-1 bg-background/90" style={StyleSheet.absoluteFill}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24 }}>
          <Box className="w-full max-w-md self-center rounded-2xl bg-card p-5">
            <VStack space="md">
              <Heading size="md" bold className="text-foreground">
                {profile ? 'Edit profile' : 'New profile'}
              </Heading>
              <HStack className="justify-center">
                <Avatar profile={{ color, avatar }} size={88} />
              </HStack>
              <Input>
                <InputField
                  value={name}
                  onChangeText={setName}
                  placeholder="Name"
                  maxLength={PROFILE_NAME_MAX}
                  autoCorrect={false}
                />
              </Input>
              <HStack space="sm" className="flex-wrap">
                {PROFILE_COLORS.map((c) => (
                  <Focusable
                    key={c}
                    onPress={() => setColor(c)}
                    className="rounded-full"
                    focusedClassName={TV_FOCUS_BORDER_CLASSNAME}
                    style={{
                      width: 34,
                      height: 34,
                      backgroundColor: c,
                      borderWidth: color === c ? 3 : 0,
                      borderColor: '#FFFFFF',
                    }}
                  >
                    <Box />
                  </Focusable>
                ))}
              </HStack>
              <HStack space="sm" className="flex-wrap">
                {PROFILE_AVATARS.map((a) => (
                  <Focusable
                    key={a}
                    onPress={() => setAvatar(a)}
                    className={`rounded-lg px-2 py-1 ${avatar === a ? 'bg-primary/30' : 'bg-background'}`}
                    focusedClassName={TV_FOCUS_BORDER_CLASSNAME}
                  >
                    <Text style={{ fontSize: 26 }}>{a}</Text>
                  </Focusable>
                ))}
              </HStack>
              <VStack space="xs">
                <Text size="sm" className="text-muted-foreground">
                  {profile?.pinHash && !removePin
                    ? 'This profile has a PIN. Enter a new one to change it.'
                    : 'Optional 4-digit PIN to open this profile.'}
                </Text>
                <Input>
                  <InputField
                    value={pin}
                    onChangeText={(t) => setPin(t.replace(/\D/g, '').slice(0, 4))}
                    placeholder="PIN (4 digits)"
                    keyboardType="number-pad"
                    secureTextEntry
                    maxLength={4}
                  />
                </Input>
                {profile?.pinHash ? (
                  <Focusable
                    onPress={() => setRemovePin((v) => !v)}
                    className="self-start rounded-md px-1 py-1"
                    focusedClassName={TV_FOCUS_BORDER_CLASSNAME}
                  >
                    <Text size="sm" className={removePin ? 'text-primary' : 'text-muted-foreground'}>
                      {removePin ? '✓ PIN will be removed' : 'Remove PIN'}
                    </Text>
                  </Focusable>
                ) : null}
              </VStack>
              {error ? (
                <Text size="sm" className="text-primary">
                  {error}
                </Text>
              ) : null}
              <HStack space="sm" className="justify-end">
                {onDelete ? (
                  <Button variant="outline" onPress={onDelete}>
                    <ButtonText>Delete</ButtonText>
                  </Button>
                ) : null}
                <Button variant="outline" onPress={onClose}>
                  <ButtonText>Cancel</ButtonText>
                </Button>
                <Button onPress={save}>
                  <ButtonText>Save</ButtonText>
                </Button>
              </HStack>
            </VStack>
          </Box>
        </ScrollView>
      </Box>
    </Modal>
  );
};

const PinPrompt = ({
  profile,
  onSuccess,
  onCancel,
}: {
  profile: Profile;
  onSuccess: () => void;
  onCancel: () => void;
}) => {
  const [pin, setPin] = useState('');
  const [wrong, setWrong] = useState(false);

  const onChange = (raw: string) => {
    const next = raw.replace(/\D/g, '').slice(0, 4);
    setPin(next);
    setWrong(false);
    if (next.length === 4) {
      if (verifyPin(profile, next)) onSuccess();
      else {
        setWrong(true);
        setPin('');
      }
    }
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onCancel}>
      <Box className="flex-1 items-center justify-center bg-background/90 px-6" style={StyleSheet.absoluteFill}>
        <Box className="w-full max-w-sm rounded-2xl bg-card p-5">
          <VStack space="md" className="items-center">
            <Avatar profile={profile} size={72} />
            <Heading size="md" bold className="text-foreground">
              Enter PIN for {profile.name}
            </Heading>
            <Input className="w-40">
              <InputField
                autoFocus
                value={pin}
                onChangeText={onChange}
                keyboardType="number-pad"
                secureTextEntry
                maxLength={4}
                textAlign="center"
              />
            </Input>
            {wrong ? (
              <Text size="sm" className="text-primary">
                Wrong PIN. Try again.
              </Text>
            ) : null}
            <Button variant="outline" onPress={onCancel}>
              <ButtonText>Cancel</ButtonText>
            </Button>
          </VStack>
        </Box>
      </Box>
    </Modal>
  );
};

export const ProfilesScreen = ({ navigation }: RootStackScreenProps<'Profiles'>) => {
  const insets = useSafeAreaInsets();
  const { profileCreationEnabled } = useAdmin();
  const [updaterOpen, setUpdaterOpen] = useState(false);
  const { profiles, activeProfile, canAdd, select, addProfile, updateProfile, removeProfile } =
    useProfiles();
  const [manage, setManage] = useState(false);
  const [editing, setEditing] = useState<Profile | 'new' | null>(null);
  const [pinFor, setPinFor] = useState<Profile | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Profile | null>(null);

  const enter = useCallback(
    (profile: Profile) => {
      setPinFor(null);
      // A different profile remounts the app (see ProfileScope) and lands on
      // Main by itself; the same profile just needs the stack reset.
      if (profile.id !== activeProfile.id) select(profile.id);
      else navigation.reset({ index: 0, routes: [{ name: 'Main' }] });
    },
    [activeProfile.id, navigation, select],
  );

  const onTilePress = (profile: Profile) => {
    if (manage) setEditing(profile);
    else if (profile.pinHash && profile.id !== activeProfile.id) setPinFor(profile);
    else enter(profile);
  };

  const editingProfile = editing && editing !== 'new' ? editing : null;

  return (
    <Box className="flex-1 bg-background" style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <HStack className="items-center justify-between px-6 pt-4">
        <Heading size="2xl" bold className="text-foreground">
          {manage ? 'Manage profiles' : "Who's watching?"}
        </Heading>
        <Focusable
          onPress={() => setManage((v) => !v)}
          className="rounded-full border border-border px-4 py-2"
          focusedClassName={TV_FOCUS_BORDER_CLASSNAME}
        >
          <Text size="sm" className="text-foreground">
            {manage ? 'Done' : 'Manage'}
          </Text>
        </Focusable>
      </HStack>

      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24 }}>
        <HStack className="flex-wrap justify-center" style={{ gap: 24 }}>
          {profiles.map((profile, index) => (
            <Focusable
              key={profile.id}
              onPress={() => onTilePress(profile)}
              hasTVPreferredFocus={index === 0}
              className="items-center rounded-2xl p-2"
              focusedClassName={`bg-primary/10 ${TV_FOCUS_BORDER_CLASSNAME}`}
            >
              <Box>
                <Avatar profile={profile} />
                {manage ? (
                  <Box className="absolute inset-0 items-center justify-center rounded-3xl bg-background/60">
                    <Text size="sm" bold className="text-foreground">
                      Edit
                    </Text>
                  </Box>
                ) : null}
              </Box>
              <Text className="mt-2 text-foreground" numberOfLines={1}>
                {profile.pinHash ? '🔒 ' : ''}
                {profile.name}
              </Text>
            </Focusable>
          ))}
          {canAdd && profileCreationEnabled ? (
            <Focusable
              onPress={() => setEditing('new')}
              className="items-center rounded-2xl p-2"
              focusedClassName={`bg-primary/10 ${TV_FOCUS_BORDER_CLASSNAME}`}
            >
              <Box
                className="items-center justify-center border border-dashed border-border"
                style={{ width: 96, height: 96, borderRadius: 24 }}
              >
                <Text style={{ fontSize: 40 }} className="text-muted-foreground">
                  +
                </Text>
              </Box>
              <Text className="mt-2 text-muted-foreground">Add profile</Text>
            </Focusable>
          ) : null}
        </HStack>
      </ScrollView>

      <HStack space="md" className="items-center justify-center pb-4">
        <Text size="xs" className="text-muted-foreground">
          2%Flick v{updateService.getCurrentVersion()}
        </Text>
        <Focusable
          onPress={() => setUpdaterOpen(true)}
          className="rounded-md px-3 py-1"
          focusedClassName={TV_FOCUS_BORDER_CLASSNAME}
        >
          <Text size="xs" className="text-primary">Check for updates</Text>
        </Focusable>
      </HStack>
      <UpdateModal visible={updaterOpen} onClose={() => setUpdaterOpen(false)} />

      {editing ? (
        <ProfileEditor
          profile={editingProfile}
          others={profiles.filter((p) => p.id !== editingProfile?.id)}
          onClose={() => setEditing(null)}
          onSave={(draft) => {
            if (editingProfile) updateProfile(editingProfile.id, draft);
            else addProfile(draft);
            setEditing(null);
          }}
          onDelete={
            editingProfile && editingProfile.id !== MAIN_PROFILE_ID && profiles.length > 1
              ? () => setConfirmDelete(editingProfile)
              : undefined
          }
        />
      ) : null}

      {pinFor ? (
        <PinPrompt profile={pinFor} onSuccess={() => enter(pinFor)} onCancel={() => setPinFor(null)} />
      ) : null}

      <ConfirmDialog
        visible={confirmDelete != null}
        title={`Delete ${confirmDelete?.name ?? 'profile'}?`}
        message="Its My List, Continue Watching and settings will be removed. Downloads are shared and are not affected."
        confirmLabel="Delete"
        destructive
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => {
          if (confirmDelete) removeProfile(confirmDelete.id);
          setConfirmDelete(null);
          setEditing(null);
        }}
      />
    </Box>
  );
};
