'use client';

import { PromptPanel } from '@/components/prompt-panel';
import type {
  FeedbackResponse,
  FeedbackPromptType,
} from '@world-gen/vllm-feedback-types';

interface PromptFeedbackCardProps {
  title: string;
  promptType: FeedbackPromptType;
  placeholder: string;
  prompt?: string;
  status?: 'idle' | 'debouncing' | 'loading' | 'streaming' | 'ready' | 'error';
  feedback?: FeedbackResponse | null;
  error?: string | null;
  onChange?: (value: string) => void;
}

export function PromptFeedbackCard({
  title,
  promptType,
  placeholder,
  prompt = '',
  status = 'idle',
  feedback = null,
  error = null,
  onChange = () => undefined,
}: PromptFeedbackCardProps) {
  return (
    <PromptPanel
      title={title}
      promptType={promptType}
      prompt={prompt}
      placeholder={placeholder}
      status={status}
      feedback={feedback}
      error={error}
      onChange={onChange}
    />
  );
}
