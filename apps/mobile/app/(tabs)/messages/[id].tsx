import { useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { deliveryStatusLabels, type MessageRow } from '@komadeck/shared/types';
import { ErrorState, FormError, LoadingState, Screen, Text } from '@/components/ui';
import { useConversation, useMarkRead, useSendMessage } from '@/api/messages';
import { useSuggestReply } from '@/api/ai';
import { relativeTime } from '@/features/clients/logic';
import { friendlyError } from '@/lib/errors';
import { useAuth } from '@/providers/AuthProvider';
import { useTheme } from '@/theme';

export default function ConversationScreen() {
  const t = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { business } = useAuth();
  const conv = useConversation(id);
  const markRead = useMarkRead(business!.id);
  const send = useSendMessage(business!.id);
  const suggest = useSuggestReply();
  const [draft, setDraft] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const listRef = useRef<FlatList<MessageRow>>(null);

  const unread = conv.data?.conversation.unread_count ?? 0;
  useEffect(() => {
    if (unread > 0) markRead.mutate(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- marcar al abrir y cuando llegan nuevos
  }, [id, unread]);

  if (conv.isPending) return <LoadingState />;
  if (conv.isError)
    return (
      <Screen scroll={false}>
        <ErrorState message={friendlyError(conv.error)} onRetry={() => conv.refetch()} />
      </Screen>
    );

  const { conversation, client, messages } = conv.data;
  const isEmail = conversation.channel === 'email';

  async function onSend() {
    const body = draft.trim();
    if (!body) return;
    setNotice(null);
    try {
      const r = await send.mutateAsync({ conversation, body });
      setDraft('');
      if (r.delivery === 'failed')
        setNotice(r.error ?? 'Guardado, pero el correo no se pudo enviar.');
      if (r.delivery === 'simulated')
        setNotice('Modo simulado: el correo no se ha enviado (falta la clave de Resend).');
    } catch (e) {
      setNotice(friendlyError(e));
    }
  }

  return (
    <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: t.colors.background }}>
      <Stack.Screen
        options={{
          title: client.name,
          headerRight: () => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Ver ficha de ${client.name}`}
              hitSlop={10}
              onPress={() => router.push(`/clients/${client.id}`)}
            >
              <Ionicons name="person-circle-outline" size={26} color={t.colors.text} />
            </Pressable>
          ),
        }}
      />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={90}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            paddingHorizontal: 20,
            paddingVertical: 8,
          }}
        >
          <Ionicons
            name={isEmail ? 'mail-outline' : 'chatbubble-outline'}
            size={14}
            color={t.colors.textMuted}
          />
          <Text variant="small" muted numberOfLines={1}>
            {isEmail
              ? `Correo · ${client.email ?? 'sin email'}${conversation.subject ? ` · ${conversation.subject}` : ''}`
              : 'Chat en directo desde tu web'}
          </Text>
        </View>
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ padding: 16, gap: 8 }}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
          renderItem={({ item: m }) => {
            const mine = m.author === 'business';
            return (
              <View
                accessible
                accessibilityLabel={`${mine ? 'Tú' : client.name}: ${m.body}`}
                style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '85%', gap: 2 }}
              >
                <View
                  style={{
                    backgroundColor: mine ? t.colors.text : t.colors.surface,
                    borderRadius: 18,
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                    borderWidth: mine ? 0 : 1,
                    borderColor: t.colors.border,
                  }}
                >
                  <Text color={mine ? t.colors.background : t.colors.text}>{m.body}</Text>
                </View>
                <Text
                  variant="small"
                  muted
                  style={{ alignSelf: mine ? 'flex-end' : 'flex-start', fontSize: 12 }}
                >
                  {relativeTime(m.created_at)}
                  {mine && m.delivery_status ? ` · ${deliveryStatusLabels[m.delivery_status]}` : ''}
                </Text>
                {mine && m.delivery_status === 'failed' && m.delivery_error ? (
                  <Text
                    variant="small"
                    color={t.colors.danger}
                    style={{ alignSelf: 'flex-end', fontSize: 12 }}
                  >
                    {m.delivery_error}
                  </Text>
                ) : null}
              </View>
            );
          }}
        />
        <View style={{ paddingHorizontal: 16 }}>
          <FormError message={notice} />
          {suggest.data?.missingInfo.length ? (
            <Text variant="small" color={t.colors.warning} accessibilityLiveRegion="polite">
              Completa antes de enviar: {suggest.data.missingInfo.join(', ')}.
            </Text>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Sugerir respuesta con Claude"
            disabled={suggest.isPending}
            onPress={() =>
              suggest.mutate(conversation.id, {
                onSuccess: (r) => {
                  setDraft(r.reply);
                  setNotice(null);
                },
                onError: (e) => setNotice(friendlyError(e)),
              })
            }
            style={{
              alignSelf: 'flex-start',
              minHeight: 40,
              justifyContent: 'center',
              paddingVertical: 6,
            }}
          >
            <Text variant="label" color={t.colors.accentText}>
              {suggest.isPending
                ? 'Claude está escribiendo…'
                : '✨ Sugerir respuesta (la revisas antes de enviar)'}
            </Text>
          </Pressable>
        </View>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'flex-end',
            gap: 8,
            padding: 12,
            borderTopWidth: 1,
            borderColor: t.colors.border,
            backgroundColor: t.colors.surface,
          }}
        >
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder={isEmail ? 'Escribe tu respuesta por correo…' : 'Escribe un mensaje…'}
            placeholderTextColor={t.colors.textMuted}
            accessibilityLabel="Tu respuesta"
            multiline
            maxLength={5000}
            style={{
              flex: 1,
              maxHeight: 140,
              minHeight: 44,
              borderWidth: 2,
              borderColor: t.colors.border,
              borderRadius: 22,
              paddingHorizontal: 14,
              paddingVertical: 10,
              color: t.colors.text,
              fontFamily: t.fonts.body,
              fontSize: 16,
            }}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isEmail ? 'Enviar correo' : 'Enviar mensaje'}
            accessibilityState={{ disabled: !draft.trim() || send.isPending, busy: send.isPending }}
            disabled={!draft.trim() || send.isPending}
            onPress={onSend}
            style={{
              width: 48,
              height: 48,
              borderRadius: 24,
              backgroundColor: t.palette.pink,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: !draft.trim() || send.isPending ? 0.5 : 1,
            }}
          >
            <Ionicons name="send" size={20} color={t.palette.ink} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
