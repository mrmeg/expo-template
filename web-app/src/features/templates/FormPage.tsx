import { zodResolver } from '@hookform/resolvers/zod'
import { Fragment, useState } from 'react'
import { Controller, useForm, type FieldPath } from 'react-hook-form'
import * as z from 'zod/mini'

import { Button, Checkbox, cx, Icon, SectionHeader, TextInput } from '@mrmeg/web-ui'

import styles from './FormPage.module.css'

const formSchema = z.object({
  name: z.string().check(z.minLength(1, 'Name is required')),
  email: z.string().check(
    z.minLength(1, 'Email is required'),
    z.regex(z.regexes.email, 'Enter a valid email'),
  ),
  city: z.string().check(z.minLength(1, 'City is required')),
  country: z.string().check(z.minLength(1, 'Country is required')),
  newsletter: z.optional(z.boolean()),
})

type FormData = z.infer<typeof formSchema>

interface StepDef {
  title: string
  description: string
  fields: FieldPath<FormData>[]
}

const STEPS: StepDef[] = [
  {
    title: 'Personal info',
    description: "Let's start with your name and email address.",
    fields: ['name', 'email'],
  },
  {
    title: 'Location',
    description: 'Where are you based?',
    fields: ['city', 'country'],
  },
  {
    title: 'Preferences',
    description: 'One last choice.',
    fields: ['newsletter'],
  },
]

export function FormPage() {
  const [currentStep, setCurrentStep] = useState(0)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const form = useForm<FormData>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: '',
      email: '',
      city: '',
      country: '',
      newsletter: false,
    },
  })

  const step = STEPS[currentStep]!
  const isLastStep = currentStep === STEPS.length - 1
  const { errors } = form.formState

  async function handleNext() {
    const valid = await form.trigger(step.fields)
    if (!valid) return
    if (isLastStep) {
      setIsSubmitting(true)
      try {
        window.alert(JSON.stringify(form.getValues(), null, 2))
      } finally {
        setIsSubmitting(false)
      }
      return
    }
    setCurrentStep(prev => prev + 1)
  }

  function handleBack() {
    if (currentStep > 0) setCurrentStep(prev => prev - 1)
  }

  return (
    <form
      noValidate
      className={styles.screen}
      data-testid="form-screen"
      onSubmit={(event) => {
        event.preventDefault()
        void handleNext()
      }}
    >
      <div className={styles.scroll}>
        <div
          className={styles.stepRow}
          role="progressbar"
          aria-label={`Step ${currentStep + 1} of ${STEPS.length}`}
          aria-valuemin={1}
          aria-valuemax={STEPS.length}
          aria-valuenow={currentStep + 1}
        >
          {STEPS.map((item, index) => {
            const isCompleted = index < currentStep
            const isCurrent = index === currentStep
            return (
              <Fragment key={item.title}>
                {index > 0 && (
                  <div className={cx(styles.connector, isCompleted && styles.connectorCompleted)} />
                )}
                <div
                  className={cx(
                    styles.stepCircle,
                    isCurrent && styles.stepCircleCurrent,
                    isCompleted && styles.stepCircleCompleted,
                  )}
                >
                  {isCompleted ? <Icon name="check" size={14} /> : String(index + 1)}
                </div>
              </Fragment>
            )
          })}
        </div>

        <div className={styles.titleContainer}>
          <SectionHeader as="h1" title={step.title} description={step.description} />
        </div>

        {currentStep === 0 && (
          <div className={styles.fieldGroup}>
            <TextInput
              label="Full name"
              placeholder="Jane Doe"
              autoCapitalize="words"
              errorText={errors.name?.message}
              {...form.register('name')}
            />
            <TextInput
              label="Email"
              type="email"
              placeholder="jane@example.com"
              autoCapitalize="none"
              errorText={errors.email?.message}
              {...form.register('email')}
            />
          </div>
        )}

        {currentStep === 1 && (
          <div className={styles.fieldGroup}>
            <TextInput
              label="City"
              placeholder="San Francisco"
              errorText={errors.city?.message}
              {...form.register('city')}
            />
            <TextInput
              label="Country"
              placeholder="United States"
              errorText={errors.country?.message}
              {...form.register('country')}
            />
          </div>
        )}

        {currentStep === 2 && (
          <div className={styles.fieldGroup}>
            <Controller
              name="newsletter"
              control={form.control}
              render={({ field }) => (
                <Checkbox
                  label="Email me product updates"
                  checked={Boolean(field.value)}
                  onCheckedChange={field.onChange}
                />
              )}
            />
          </div>
        )}
      </div>

      <div className={styles.nav}>
        {currentStep > 0 ? (
          <Button preset="outline" onClick={handleBack} disabled={isSubmitting}>
            Back
          </Button>
        ) : (
          <div className={styles.navSpacer} />
        )}
        <Button type="submit" preset="default" loading={isSubmitting} disabled={isSubmitting}>
          {isLastStep ? 'Create profile' : 'Next'}
        </Button>
      </div>
    </form>
  )
}
