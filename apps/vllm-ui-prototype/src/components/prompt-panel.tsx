'use client';

import type {
  FeedbackResponse,
  FeedbackPromptType,
} from '@world-gen/vllm-feedback-types';

interface PromptPanelProps {
  title: string;
  promptType: FeedbackPromptType;
  prompt: string;
  placeholder: string;
  status: 'idle' | 'debouncing' | 'loading' | 'streaming' | 'ready' | 'error';
  feedback: FeedbackResponse | null;
  error: string | null;
  onChange: (value: string) => void;
}

function statusLabel(status: PromptPanelProps['status']): string {
  switch (status) {
    case 'debouncing':
      return 'Waiting';
    case 'loading':
      return 'Loading';
    case 'streaming':
      return 'Streaming';
    case 'ready':
      return 'Ready';
    case 'error':
      return 'Error';
    default:
      return 'Idle';
  }
}

export function PromptPanel({
  title,
  promptType,
  prompt,
  placeholder,
  status,
  feedback,
  error,
  onChange,
}: PromptPanelProps) {
  return (
    <section className="prompt-panel" aria-labelledby={`${promptType}-title`}>
      <header className="prompt-panel__header">
        <div>
          <p className="prompt-panel__eyebrow">{promptType.replace('_', ' ')}</p>
          <h2 id={`${promptType}-title`}>{title}</h2>
        </div>
        <span className={`prompt-panel__status prompt-panel__status--${status}`}>
          {statusLabel(status)}
        </span>
      </header>

      <label className="prompt-panel__field">
        <span className="sr-only">{title}</span>
        <textarea
          value={prompt}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          rows={8}
        />
      </label>

      <div className="prompt-panel__feedback">
        {error ? (
          <p className="feedback-error">{error}</p>
        ) : feedback ? (
          <>
            <div className="feedback-block">
              <h3>Summary</h3>
              <p>{feedback.summary}</p>
            </div>
            <div className="feedback-block feedback-score">
              <h3>Quality Score</h3>
              <span>{feedback.qualityScore}/100</span>
              <div className="feedback-score__bar" aria-hidden="true">
                <span style={{ width: `${feedback.qualityScore}%` }} />
              </div>
            </div>
            <div className="feedback-block">
              <h3>Suggestions</h3>
              <ul className="feedback-list">
                {feedback.suggestions.map((suggestion) => (
                  <li key={suggestion}>{suggestion}</li>
                ))}
              </ul>
            </div>
            <div className="feedback-block">
              <h3>Warnings</h3>
              <ul className="feedback-list">
                {feedback.warnings.map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
            </div>
            <div className="feedback-block">
              <h3>Follow-up Questions</h3>
              <ul className="feedback-list">
                {feedback.followUpQuestions.map((question) => (
                  <li key={question}>{question}</li>
                ))}
              </ul>
            </div>
            <div className="feedback-block">
              <h3>Structured Tags</h3>
              <div className="feedback-tags">
                {feedback.structuredTags.map((tag) => (
                  <span key={tag} className="feedback-tag">
                    {tag}
                  </span>
                ))}
              </div>
            </div>
            <div className="feedback-block">
              <h3>Revised Prompt</h3>
              <p>{feedback.revisedPrompt}</p>
            </div>
          </>
        ) : (
          <p className="feedback-empty">Start typing to get debounced feedback from the configured service.</p>
        )}
      </div>
    </section>
  );
}
