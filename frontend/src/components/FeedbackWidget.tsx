import { useState, type ReactNode } from 'react';
import { ThumbsUp, ThumbsDown, Check, MessageSquare } from 'lucide-react';
import { feedbackService, FEEDBACK_COMMENT_MAX_LENGTH, type FeedbackType } from '../services/feedback';
import { Sheet } from './ui/Sheet';

interface FeedbackFormProps {
  /** Ties the feedback to a generated mosaic; omit for general feedback */
  sessionId?: string;
  title?: string;
  onSubmitted?: () => void;
}

/** Thumbs up or down, plus an optional box for suggestions */
export function FeedbackForm({ sessionId, title, onSubmitted }: FeedbackFormProps) {
  const [rating, setRating] = useState<FeedbackType | null>(null);
  const [comment, setComment] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async () => {
    if (!rating) return;
    setIsSubmitting(true);
    setError('');
    try {
      await feedbackService.submit(rating, comment, sessionId);
      setIsSubmitted(true);
      onSubmitted?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit feedback');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isSubmitted) {
    return (
      <div role="status" className="flex flex-col items-center gap-3 py-6">
        <span className="pop w-11 h-11 rounded-full bg-accent text-bg flex items-center justify-center">
          <Check className="w-5 h-5" strokeWidth={2.25} />
        </span>
        <p className="text-text-subtle">Thanks for your feedback!</p>
      </div>
    );
  }

  const commentId = `feedback-comment-${sessionId ?? 'general'}`;

  return (
    <div className="space-y-4">
      {title && <h2 className="text-headline font-semibold">{title}</h2>}

      <div className="flex gap-2" role="group" aria-label="Rating">
        <RatingButton
          label="Thumbs up"
          selected={rating === 'thumbs_up'}
          onClick={() => setRating('thumbs_up')}
          icon={<ThumbsUp className="w-5 h-5" strokeWidth={1.75} />}
        />
        <RatingButton
          label="Thumbs down"
          selected={rating === 'thumbs_down'}
          onClick={() => setRating('thumbs_down')}
          icon={<ThumbsDown className="w-5 h-5" strokeWidth={1.75} />}
        />
      </div>

      <div>
        <div className="flex items-baseline justify-between gap-3 mb-2">
          <label htmlFor={commentId} className="label">Suggestions (optional)</label>
          {comment.length > 0 && (
            <span className="text-micro text-text-muted tabular-nums">{comment.length}/{FEEDBACK_COMMENT_MAX_LENGTH}</span>
          )}
        </div>
        <textarea
          id={commentId}
          value={comment}
          onChange={e => setComment(e.target.value.slice(0, FEEDBACK_COMMENT_MAX_LENGTH))}
          placeholder={rating === 'thumbs_down' ? 'What went wrong, or what should we change?' : 'What do you like, or what would make it better?'}
          rows={3}
          maxLength={FEEDBACK_COMMENT_MAX_LENGTH}
          className="field block resize-y"
        />
      </div>

      {error && <p role="alert" className="text-error-light text-caption">{error}</p>}

      <button onClick={handleSubmit} disabled={!rating || isSubmitting} className="btn-tinted w-full">
        {isSubmitting ? 'Sending…' : rating ? 'Send feedback' : 'Pick thumbs up or down'}
      </button>
    </div>
  );
}

function RatingButton({ label, selected, onClick, icon }: {
  label: string;
  selected: boolean;
  onClick: () => void;
  icon: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      aria-label={label}
      className={`${selected ? 'btn bg-accent text-bg' : 'btn-secondary'} flex-1`}
      style={{ minHeight: 48 }}
    >
      {icon}
    </button>
  );
}

/** Header button that opens the feedback form, available on every page */
export function FeedbackButton() {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <button onClick={() => setIsOpen(true)} className="link-quiet">
        <MessageSquare className="w-4 h-4" strokeWidth={1.75} />
        Feedback
      </button>

      {isOpen && (
        <Sheet label="Send feedback" title="What do you think?" onClosed={() => setIsOpen(false)}>
          {(close) => <FeedbackForm onSubmitted={() => setTimeout(close, 2000)} />}
        </Sheet>
      )}
    </>
  );
}
