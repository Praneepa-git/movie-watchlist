import { useEffect, useId, useRef, useState } from 'react'
import { LoaderCircle, Plus, Save } from 'lucide-react'
import { createMovieFormValues, validateMovieForm } from '../utils/movieFormValidation.js'

const fieldLabels = {
  title: 'Movie title',
  releaseYear: 'Release year',
  genre: 'Genre',
  director: 'Director',
  duration: 'Duration in minutes',
  posterUrl: 'Poster URL',
  description: 'Description',
  status: 'Viewing status',
  rating: 'Personal rating',
  review: 'Personal review',
  isFavorite: 'Favorite',
  watchedDate: 'Watched date',
}

function FormField({ id, label, required, hint, error, children }) {
  return (
    <div className="min-w-0 space-y-2 [overflow-wrap:anywhere]">
      <label htmlFor={id} className="block text-sm font-semibold">
        {label}{required && <span className="ml-1 text-rating" aria-hidden="true">*</span>}
      </label>
      {children}
      {hint && <p id={`${id}-hint`} className="text-sm text-text-secondary">{hint}</p>}
      {error && <p id={`${id}-error`} className="text-sm text-rating">{error}</p>}
    </div>
  )
}

function MovieForm({ initialValues, onSubmit, onCancel, submitLabel = 'Add Movie', mode = 'create' }) {
  const formId = useId()
  const [values, setValues] = useState(() => createMovieFormValues(initialValues))
  const [errors, setErrors] = useState({})
  const [submissionError, setSubmissionError] = useState(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [feedback, setFeedback] = useState('')
  const submissionLock = useRef(false)
  const isMounted = useRef(false)
  const errorSummaryRef = useRef(null)
  const [maximumReleaseYear] = useState(() => new Date().getFullYear() + 5)

  useEffect(() => {
    isMounted.current = true
    return () => { isMounted.current = false }
  }, [])

  function fieldId(name) {
    return `${formId}-${name}`
  }

  function handleChange(event) {
    setFeedback('')
    const { name, value, type, checked } = event.target
    setValues((previous) => ({ ...previous, [name]: type === 'checkbox' ? checked : value }))
    setErrors((previous) => {
      const next = { ...previous }
      delete next[name]
      return next
    })
  }

  function controlProps(name, hint) {
    // Stable descriptions connect hints and field errors to the same shared Add/Edit controls.
    const id = fieldId(name)
    return {
      id,
      name,
      value: values[name],
      onChange: handleChange,
      className: 'form-control',
      'aria-invalid': errors[name] ? true : undefined,
      'aria-describedby': [hint && `${id}-hint`, errors[name] && `${id}-error`].filter(Boolean).join(' ') || undefined,
    }
  }

  function renderField(name, { required = false, hint, type = 'text', ...inputProps } = {}) {
    return (
      <FormField id={fieldId(name)} label={fieldLabels[name]} required={required} hint={hint} error={errors[name]}>
        <input {...controlProps(name, hint)} type={type} required={required} {...inputProps} />
      </FormField>
    )
  }

  function focusErrorSummary() {
    requestAnimationFrame(() => errorSummaryRef.current?.focus())
  }

  async function handleSubmit(event) {
    event.preventDefault()
    // A ref closes the gap before React renders the disabled submit button.
    if (submissionLock.current) return

    const validationValues = { ...values }
    for (const name of ['releaseYear', 'duration', 'rating', 'watchedDate']) {
      // Number/date inputs can display an incomplete value while exposing an empty string.
      if (event.currentTarget.elements.namedItem(name)?.validity.badInput) validationValues[name] = 'invalid'
    }
    const result = validateMovieForm(validationValues, undefined, mode === 'edit' ? initialValues : undefined)
    setErrors(result.errors)
    setSubmissionError(null)
    if (!result.payload) {
      focusErrorSummary()
      return
    }
    if (mode === 'edit' && Object.keys(result.payload).length === 0) {
      setFeedback('No changes to save.')
      return
    }

    submissionLock.current = true
    setIsSubmitting(true)
    try {
      await onSubmit(result.payload)
    } catch (error) {
      if (isMounted.current) {
        setSubmissionError(error.message || 'The movie could not be saved. Please try again.')
        focusErrorSummary()
      }
    } finally {
      submissionLock.current = false
      if (isMounted.current) setIsSubmitting(false)
    }
  }

  return (
    <form noValidate onSubmit={handleSubmit} aria-busy={isSubmitting} className="mx-auto w-full max-w-4xl space-y-6">
      <p className="text-sm text-text-secondary">Fields marked <span className="text-rating">*</span> are required.</p>

      {(Object.keys(errors).length > 0 || submissionError) && (
        <div ref={errorSummaryRef} tabIndex={-1} role="alert" className="space-y-3 rounded-xl border border-rating bg-surface p-5">
          <h2 className="text-lg">{submissionError ? 'Movie could not be saved' : 'Please check the form'}</h2>
          {submissionError && <p className="text-text-secondary [overflow-wrap:anywhere]">{submissionError} Your entries have been preserved.</p>}
          {Object.keys(errors).length > 0 && (
            <ul className="list-inside list-disc space-y-2 text-sm">
              {Object.entries(errors).map(([name, message]) => (
                <li key={name}><a href={`#${fieldId(name)}`} className="rounded-sm underline underline-offset-4">{fieldLabels[name]}: {message}</a></li>
              ))}
            </ul>
          )}
        </div>
      )}

      <fieldset disabled={isSubmitting} className="min-w-0 rounded-2xl border border-border bg-surface p-4 sm:p-6">
        <legend className="px-2 text-xl font-semibold">Movie Information</legend>
        <div className="grid min-w-0 gap-6 md:grid-cols-2">
          {renderField('title', { required: true, autoComplete: 'off' })}
          {renderField('releaseYear', { required: true, type: 'number', min: 1888, max: maximumReleaseYear, step: 1, hint: `1888 to ${maximumReleaseYear}.` })}
          {renderField('genre', { required: true, hint: 'Enter a genre, such as Drama or Science fiction.' })}
          {renderField('director')}
          {renderField('duration', { type: 'number', step: 'any', hint: 'Positive minutes; decimals are allowed.' })}
          {renderField('posterUrl', { type: 'url', hint: 'Optional full HTTP or HTTPS image URL.' })}
          <div className="md:col-span-2">
            <FormField id={fieldId('description')} label={fieldLabels.description} error={errors.description}>
              <textarea {...controlProps('description')} rows={4} className="form-control resize-y" />
            </FormField>
          </div>
        </div>
      </fieldset>

      <fieldset disabled={isSubmitting} className="min-w-0 rounded-2xl border border-border bg-surface p-4 sm:p-6">
        <legend className="px-2 text-xl font-semibold">Viewing Information</legend>
        <div className="grid min-w-0 gap-6 md:grid-cols-2">
          <FormField id={fieldId('status')} label={fieldLabels.status} error={errors.status}>
            <select {...controlProps('status')}>
              <option value="PLANNED">Planned</option>
              <option value="WATCHING">Watching</option>
              <option value="WATCHED">Watched</option>
            </select>
          </FormField>
          {renderField('rating', { type: 'number', min: 1, max: 10, step: 'any', hint: 'Optional score from 1 to 10; decimals are allowed.' })}
          {renderField('watchedDate', { type: 'date', hint: 'Optional. Viewing status does not set or clear this date.' })}
          <div className="flex min-w-0 items-center">
            <label htmlFor={fieldId('isFavorite')} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-sm text-sm font-semibold">
              <input
                id={fieldId('isFavorite')}
                name="isFavorite"
                type="checkbox"
                checked={values.isFavorite}
                onChange={handleChange}
                aria-invalid={errors.isFavorite ? true : undefined}
                aria-describedby={errors.isFavorite ? `${fieldId('isFavorite')}-error` : undefined}
                className="size-5 shrink-0 accent-primary"
              />
              Mark as favorite
            </label>
            {errors.isFavorite && <p id={`${fieldId('isFavorite')}-error`} className="text-sm text-rating">{errors.isFavorite}</p>}
          </div>
          <div className="md:col-span-2">
            <FormField id={fieldId('review')} label={fieldLabels.review} error={errors.review}>
              <textarea {...controlProps('review')} rows={4} className="form-control resize-y" />
            </FormField>
          </div>
        </div>
      </fieldset>

      <p role="status" className="text-sm text-text-secondary">{isSubmitting ? 'Saving movie. Please wait...' : feedback}</p>
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <button type="button" onClick={onCancel} disabled={isSubmitting} className="min-h-11 rounded-lg border border-border px-5 py-3 font-semibold hover:bg-surface disabled:cursor-wait">
          Cancel
        </button>
        <button type="submit" disabled={isSubmitting} className="button-primary gap-2 disabled:cursor-wait">
          {isSubmitting ? <LoaderCircle aria-hidden="true" className="size-5 motion-safe:animate-spin" /> : mode === 'edit' ? <Save aria-hidden="true" className="size-5" /> : <Plus aria-hidden="true" className="size-5" />}
          {isSubmitting ? 'Saving...' : submitLabel}
        </button>
      </div>
    </form>
  )
}

export default MovieForm
