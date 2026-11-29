import { useState, type FormEvent, type KeyboardEvent } from 'react'
import type { AirQualitySnapshot } from '../../types/airQuality'
import type { FamilyProfile } from '../../types/profile'
import type { DailyPlan } from '../../server/ai/schemas/dailyPlanSchema'
import { useAccessibility } from '../../contexts/AccessibilityContext'
import {
  buildChatContext,
  completedChatHistory,
  sendChatMessage,
} from '../../services/chat'

type Props = {
  snapshot: AirQualitySnapshot | null
  profile: FamilyProfile | null
  plan: DailyPlan | null
}

type Message = {
  role: 'user' | 'assistant'
  text: string
  source?: 'ai' | 'fallback'
}

/** Grounded, accessible chat panel with a retryable same-origin API request. */
export function ChatPanel({ snapshot, profile, plan }: Props) {
  const { settings, t } = useAccessibility()
  const language = settings.language
  const [messages, setMessages] = useState<Message[]>([])
  const [question, setQuestion] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pendingMessage, setPendingMessage] = useState<string | null>(null)

  async function sendMessage(rawMessage: string, retry = false) {
    const message = rawMessage.trim()
    if (!message || message.length > 500 || isLoading) return

    if (!retry) {
      setMessages((items) => [...items, { role: 'user', text: message }])
      setQuestion('')
    }
    setPendingMessage(message)
    setError(null)
    setIsLoading(true)

    try {
      const reply = await sendChatMessage({
        message,
        language,
        history: completedChatHistory(messages),
        context: buildChatContext(snapshot, profile, plan),
      })
      setMessages((items) => [
        ...items,
        { role: 'assistant', text: reply.reply, source: reply.source },
      ])
      setPendingMessage(null)
    } catch {
      setError(t('The chat could not reach a response. Please retry.'))
    } finally {
      setIsLoading(false)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void sendMessage(question)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (
      event.key === 'Enter' &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault()
      void sendMessage(question)
    }
  }

  const dataTime = snapshot ? new Date(snapshot.retrievedAt) : null
  const hasValidTime = dataTime !== null && Number.isFinite(dataTime.getTime())

  return (
    <main
      className="min-w-0"
      data-page-route="ask-aerosafe"
      id="main-content"
      tabIndex={-1}
    >
      <section
        aria-labelledby="chat-title"
        className="rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6"
      >
        <h1
          className="font-display text-2xl font-semibold text-ink"
          id="chat-title"
        >
          {t('Ask AeroSafe')}
        </h1>
        <p className="mt-2 text-sm leading-6 text-muted">
          {t(
            'General guidance only, not medical advice. For personal medical decisions, consult a qualified healthcare professional.',
          )}
        </p>
        <p className="mt-3 rounded-lg bg-canvas px-3 py-2 text-xs text-muted">
          {snapshot && hasValidTime ? (
            <>
              {snapshot.isDemoData
                ? t('Based on demo data from')
                : t('Based on live data from')}{' '}
              <time dateTime={snapshot.retrievedAt}>
                {dataTime.toLocaleString(language === 'Hindi' ? 'hi-IN' : 'en')}
              </time>
              {snapshot.isDemoData && ` · ${t('not live')}`}
            </>
          ) : (
            t(
              'No live air-quality data is loaded. Answers may be general; check local official advisories.',
            )
          )}
        </p>

        <div
          aria-label={t('Chat messages')}
          aria-live="polite"
          aria-relevant="additions text"
          className="mt-4 max-h-[28rem] space-y-3 overflow-y-auto rounded-xl border border-line bg-canvas p-3 sm:p-4"
          role="log"
        >
          {messages.length === 0 && (
            <p className="text-sm text-muted">
              {t(
                'Ask about outdoor timing, masks, school travel, or indoor air.',
              )}
            </p>
          )}
          {messages.map((message, index) => (
            <article
              className={`max-w-[92%] whitespace-pre-wrap rounded-xl px-3 py-2.5 text-sm leading-6 sm:max-w-[85%] ${message.role === 'user' ? 'ml-auto bg-forest text-white' : 'bg-surface text-ink'}`}
              key={`${message.role}-${index}`}
            >
              <p className="mb-1 text-[11px] font-semibold opacity-80">
                {message.role === 'user' ? t('You said') : t('AeroSafe said')}
                {message.source && (
                  <span className="ml-2">
                    ·{' '}
                    {message.source === 'ai'
                      ? t('AI reply')
                      : t('Rule-based fallback')}
                  </span>
                )}
              </p>
              <p>{message.text}</p>
            </article>
          ))}
          {isLoading && (
            <p className="text-sm text-muted" role="status">
              {t('AeroSafe is thinking…')}
            </p>
          )}
        </div>

        <div
          aria-label={t('Suggested questions')}
          className="mt-4 flex flex-wrap gap-2"
        >
          {[
            t('Can my child go to school today?'),
            t('Best time for a walk?'),
            t('Which mask should I use?'),
            t('How should I use an air purifier?'),
          ].map((suggestion) => (
            <button
              className="focus-ring rounded-full border border-line bg-surface px-3 py-2 text-left text-xs font-medium text-ink hover:bg-canvas disabled:opacity-50"
              disabled={isLoading}
              key={suggestion}
              onClick={() => void sendMessage(suggestion)}
              type="button"
            >
              {suggestion}
            </button>
          ))}
        </div>

        {error && (
          <div
            className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-900"
            role="alert"
          >
            <p>{error}</p>
            <button
              className="focus-ring rounded-lg border border-current px-3 py-2 font-semibold"
              disabled={isLoading || pendingMessage === null}
              onClick={() => {
                if (pendingMessage) void sendMessage(pendingMessage, true)
              }}
              type="button"
            >
              {t('Retry')}
            </button>
          </div>
        )}

        <form
          className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-end"
          onSubmit={submit}
        >
          <label className="flex-1">
            <span className="sr-only">{t('Ask AeroSafe a question')}</span>
            <textarea
              aria-label={t('Ask AeroSafe a question')}
              className="focus-ring min-h-12 w-full resize-y rounded-xl border border-line bg-surface px-3.5 py-3 text-sm text-ink"
              maxLength={500}
              onChange={(event) => setQuestion(event.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={t('When is a lower-pollution time to exercise?')}
              rows={2}
              value={question}
            />
          </label>
          <button
            className="focus-ring rounded-xl bg-forest px-5 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
            disabled={!question.trim() || question.length > 500 || isLoading}
            type="submit"
          >
            {t('Send')}
          </button>
        </form>
      </section>
    </main>
  )
}
