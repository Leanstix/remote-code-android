import { useState, type ReactNode } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useTheme } from './theme';
import { Button, Field } from './ui';
import { keyOf, type Reply, type SharedSource, type Waiting } from './useRelay';

type Respond = (source: SharedSource, waitingId: string, reply: Reply) => Promise<string>;
const assistant = (source: SharedSource) => source.provider === 'codex' ? 'Codex' : 'Claude Code';
// "Working in VS Code", or nothing for a conversation that is only saved.
export const whereabouts = ({ status, openIn }: Pick<SharedSource, 'status' | 'openIn'>) => status === 'working' ? openIn ? `Working in ${openIn}` : 'Working' : openIn ? `Open in ${openIn}` : '';
// "Claude Code · Fix checkout" without the part that is shown next to it already.
export const conversationName = (source: SharedSource) => source.name.replace(/^(Claude Code|Codex|AI workspace) · /, '');

// Something an assistant cannot continue without: a permission to give or questions to answer.
export function WaitingCard({ source, item, respond, inside, children }: { source: SharedSource; item: Waiting; respond: Respond; inside?: boolean; children?: ReactNode }) {
  const { s } = useTheme();
  const questions = item.questions ?? [];
  const [chosen, setChosen] = useState<Record<string, string[]>>({});
  const [written, setWritten] = useState<Record<string, string>>({});
  const [own, setOwn] = useState<string[]>([]);
  const [state, setState] = useState<'' | 'sending' | 'sent'>('');
  const [error, setError] = useState('');
  // One question with one answer is settled by a single tap.
  const direct = questions.length === 1 && !questions[0].many && questions[0].options.length > 0 && !own.length;
  async function reply(value: Reply) {
    setState('sending'); setError('');
    const failed = await respond(source, item.id, value);
    setState(failed ? '' : 'sent'); setError(failed);
  }
  const answers = () => Object.fromEntries(questions.map(question => {
    const text = written[question.id]?.trim();
    return [question.id, [...chosen[question.id] ?? [], ...text ? [text] : []]];
  }));
  const complete = questions.every(question => answers()[question.id].length > 0);
  function choose(id: string, option: string, many?: boolean) {
    if (direct) { void reply({ [id]: [option] }); return; }
    setChosen(all => {
      const now = all[id] ?? [];
      return { ...all, [id]: many ? now.includes(option) ? now.filter(value => value !== option) : [...now, option] : [option] };
    });
    if (!many) setWritten(all => ({ ...all, [id]: '' }));
  }
  const disabled = !source.interactive || state !== '';
  const note = error || (state === 'sending' ? 'Sending your answer…' : state === 'sent' ? 'Answered. Waiting for the assistant to go on.'
    : source.interactive ? '' : 'This was shared to watch only, so answer it on the computer.');
  return <View style={s.waiting}>
    {!inside && <Text style={s.waitingWho}>{assistant(source)} in {conversationName(source)}, on {source.deviceName}</Text>}
    {item.kind === 'approval' ? <>
      <Text style={s.heading} accessibilityRole="header">{item.title}</Text>
      {item.detail ? <View style={s.waitingDetail}><Text selectable style={s.mono}>{item.detail}</Text></View> : null}
      <View style={s.row}><Button kind="main" label="Approve" disabled={disabled} onPress={() => void reply('approve')} />
        <Button label="Decline" disabled={disabled} onPress={() => void reply('decline')} />{children}</View>
    </> : <>
      {questions.map(question => <View key={question.id} style={{ gap: 10 }}><Text style={s.heading}>{question.full ?? question.question}</Text>
        {question.many && <Text style={s.waitingWho}>Choose as many as you like.</Text>}
        {question.options.length > 0 && <View style={question.about ? { gap: 10 } : s.row}>{question.options.map((option, index) => {
          const { text, preview } = question.about?.[index] ?? {};
          const button = <Button key={option} label={option} detail={text} disabled={disabled}
            on={direct ? undefined : !!chosen[question.id]?.includes(option)} onPress={() => choose(question.id, option, question.many)} />;
          return preview ? <View key={option} style={{ gap: 4 }}>{button}<ScrollView horizontal style={s.code} contentContainerStyle={{ paddingRight: 28 }}><Text selectable style={s.commandText}>{preview}</Text></ScrollView></View> : button;
        })}</View>}
        {question.options.length > 0 && !own.includes(question.id) && <View style={s.row}><Button kind="plain" icon="edit" label="Write my own answer" name={questions.length > 1 ? `Write my own answer to: ${question.question}` : undefined}
          disabled={disabled} onPress={() => setOwn(all => [...all, question.id])} /></View>}
        {(own.includes(question.id) || !question.options.length) && <Field autoFocus={own.at(-1) === question.id} accessibilityLabel={`Your answer to: ${question.question}`} editable={!disabled} maxLength={2000} placeholder="Your answer" value={written[question.id] ?? ''}
          onChangeText={text => { setWritten(all => ({ ...all, [question.id]: text })); if (!question.many) setChosen(all => ({ ...all, [question.id]: [] })); }} />}
      </View>)}
      <View style={s.row}>{!direct && <Button kind="main" label="Send answer" disabled={disabled || !complete} onPress={() => void reply(answers())} />}{children}</View>
    </>}
    {note ? <Text accessibilityLiveRegion="polite" style={error ? s.error : s.waitingWho}>{note}</Text> : null}
  </View>;
}

export const waitingIn = (sources: SharedSource[]) => sources.flatMap(source => (source.waiting ?? []).map(item => ({ source, item, key: `${keyOf(source)}/${item.id}` })));
