'use client'

import { forwardRef, useImperativeHandle, useRef, type ComponentProps } from 'react'
import { MultiSelect as DsMultiSelect } from '@mdesign-solutions/ui'

type MultiSelectProps = ComponentProps<typeof DsMultiSelect>

/**
 * The design system's MultiSelect keeps the typed filter after a pick. Here, picking an option clears it,
 * so the next search starts fresh; unticking keeps it, to untick more from the same results.
 * The filter text is internal to the DS component, so it is cleared the way typing would: set the input's
 * value and fire an input event, which React hands to the component's own onChange.
 */
export const MultiSelect = forwardRef<HTMLInputElement, MultiSelectProps>(function MultiSelect(
  { onChange, ...props },
  ref,
) {
  const inputRef = useRef<HTMLInputElement>(null)
  useImperativeHandle(ref, () => inputRef.current as HTMLInputElement)
  const picked = useRef(props.value?.length ?? props.defaultValue?.length ?? 0)
  if (props.value) picked.current = props.value.length

  return (
    <DsMultiSelect
      {...props}
      ref={inputRef}
      onChange={values => {
        const added = values.length > picked.current
        picked.current = values.length
        onChange?.(values)
        const input = inputRef.current
        if (added && input?.value) clearTypedText(input)
      }}
    />
  )
})

function clearTypedText(input: HTMLInputElement) {
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
  setValue?.call(input, '')
  input.dispatchEvent(new Event('input', { bubbles: true }))
}
