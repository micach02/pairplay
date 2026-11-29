import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Plus, Trash2 } from 'lucide-react'
import Button from '@/components/common/Button'
import Input, { Select, Textarea } from '@/components/common/Input'
import { Badge, Card, EmptyState, Skeleton } from '@/components/common/Display'
import { ConfirmDialog } from '@/components/common/Modal'
import { Link } from 'react-router-dom'
import { useAsync } from '@/hooks/useAsync'
import { useAuth } from '@/contexts/AuthContext'
import { useCouple } from '@/contexts/CoupleContext'
import { useToast } from '@/contexts/ToastContext'
import { createCustomQuestion, deleteCustomQuestion, listCustomQuestions } from '@/services/games/gameService'
import { customQuestionSchema } from '@/utils/validation'
import { friendlyError } from '@/utils/errors'

/** Private custom questions / prompts for one game (visible only to the couple). */
export default function CustomQuestions({ game }) {
  const { user } = useAuth()
  const { couple, isConnected } = useCouple()
  const toast = useToast()
  const isTD = game.engine === 'truth_dare'
  const wantsAnswer = game.engine === 'compare_judge'
  const [type, setType] = useState('truth')
  const [toDelete, setToDelete] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const list = useAsync(() => listCustomQuestions(game.id, couple.id), [game.id, couple?.id], { enabled: isConnected })
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(customQuestionSchema), defaultValues: { prompt: '', answer: '' } })

  if (!isConnected) {
    return (
      <Card>
        <h3 className="text-lg">Add your own</h3>
        <p className="mt-1 text-sm text-ink-soft">
          {couple ? 'Custom questions unlock as soon as your partner accepts your invitation.' : 'Custom questions belong to your couple space.'}{' '}
          <Link to="/pair" className="font-bold text-primary-700 underline">{couple ? 'Share your invitation' : 'Create one'}</Link>{couple ? '.' : ' to add your own.'}
        </p>
      </Card>
    )
  }

  const onSubmit = async (v) => {
    try {
      await createCustomQuestion({
        gameId: game.id,
        coupleId: couple.id,
        userId: user.id,
        prompt: v.prompt,
        answer: wantsAnswer ? v.answer : '',
        type: isTD ? type : 'text',
        category: 'custom',
      })
      reset()
      toast.success('Added. It will be asked first in your next game.')
      list.reload()
    } catch (e) {
      toast.error(friendlyError(e))
    }
  }

  return (
    <Card>
      <h3 className="text-lg">Your custom {isTD ? 'prompts' : 'questions'}</h3>
      <p className="mt-1 text-sm text-ink-soft">Private to the two of you. They're asked first when you play.</p>

      <form onSubmit={handleSubmit(onSubmit)} className="mt-4 space-y-3" noValidate>
        {isTD && (
          <Select
            label="Type"
            value={type}
            onChange={(e) => setType(e.target.value)}
            options={[
              { value: 'truth', label: 'Truth' },
              { value: 'dare', label: 'Dare' },
            ]}
          />
        )}
        <Textarea
          label={isTD ? 'Your prompt' : 'Your question'}
          rows={2}
          maxLength={500}
          placeholder={wantsAnswer ? 'Where did we have our first kiss?' : isTD ? 'Do your best impression of our favorite waiter' : 'What is our dream road trip?'}
          error={errors.prompt?.message}
          {...register('prompt')}
        />
        {wantsAnswer && <Input label="Answer to remember (optional)" placeholder="Shown after the reveal" error={errors.answer?.message} {...register('answer')} />}
        <Button type="submit" icon={Plus} loading={isSubmitting} size="sm">
          Add
        </Button>
      </form>

      <div className="mt-5 space-y-2">
        {list.loading ? (
          <Skeleton className="h-14 w-full" />
        ) : list.data?.length ? (
          list.data.map((q) => (
            <div key={q.id} className="flex items-start justify-between gap-3 rounded-2xl bg-canvas p-3">
              <div className="min-w-0">
                {isTD && <Badge tone={q.question_type === 'dare' ? 'pink' : 'purple'}>{q.question_type}</Badge>}
                <p className="mt-1 break-words text-sm font-semibold">{q.prompt}</p>
                {q.answer && <p className="mt-0.5 text-xs text-ink-soft">Answer: {q.answer}</p>}
              </div>
              <button onClick={() => setToDelete(q)} aria-label={`Delete “${q.prompt}”`} className="rounded-xl p-2 text-ink-soft hover:bg-danger-soft hover:text-danger-deep">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))
        ) : (
          <EmptyState emoji="✍️" title="Nothing yet" description="Add a question that only the two of you would know." className="py-6" />
        )}
      </div>

      <ConfirmDialog
        open={Boolean(toDelete)}
        onClose={() => setToDelete(null)}
        danger
        loading={deleting}
        title="Delete this question?"
        description="It will no longer appear in your games."
        confirmLabel="Delete"
        onConfirm={async () => {
          setDeleting(true)
          try {
            await deleteCustomQuestion(toDelete.id)
            setToDelete(null)
            list.reload()
          } catch (e) {
            toast.error(friendlyError(e))
          } finally {
            setDeleting(false)
          }
        }}
      />
    </Card>
  )
}
