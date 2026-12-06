import { ActionForm, Submit } from '@/components/forms'
import { BUTTON_PRIMARY, Field, Input, Select, Textarea } from '@/components/ui'
import { addMyTask, updateMyTask } from '@/lib/actions/team'
import { PRIORITIES } from '@/lib/constants.mjs'

/**
 * Adding a task in the team workspace, or changing one you gave. It can be for
 * you, a teammate or a founder, and filed under a project you work on.
 */
export function TeamTaskForm({ team, projects, meId, today, task = null, defaultProject = '' }) {
  const people = team.map((p) => ({ value: p.id, label: p.id === meId ? `${p.name} (me)` : p.role === 'founder' ? `${p.name} · Founder` : p.name }))
  return (
    <ActionForm
      action={task ? updateMyTask : addMyTask}
      reset={!task}
      closeOnSuccess
      success={task ? 'Task saved' : 'Task added'}
      className="grid gap-4 px-4 pb-4 pt-1 sm:grid-cols-2"
    >
      {task && <input type="hidden" name="id" value={task.id} />}
      <div className="sm:col-span-2">
        <Field label="Task">
          <Input name="title" required defaultValue={task?.title ?? ''} placeholder="What needs doing" autoComplete="off" data-autofocus="" />
        </Field>
      </div>
      <Field label="For">
        <Select name="assignee_id" options={people} defaultValue={task?.assignee_id ?? meId} />
      </Field>
      <Field label="Project">
        <Select
          name="project_id"
          blank="No project"
          options={projects.map((p) => ({ value: p.id, label: `${p.company_name} · ${p.name}` }))}
          defaultValue={task?.project_id ?? defaultProject}
        />
      </Field>
      <Field label="Due">
        <Input type="date" name="due_date" min={task ? undefined : today} defaultValue={task?.due_date ?? ''} />
      </Field>
      <Field label="Time" hint="A reminder goes off then. Without a time, at 9 am.">
        <Input type="time" name="due_time" defaultValue={task?.due_time ?? ''} />
      </Field>
      <Field label="Priority">
        <Select name="priority" options={PRIORITIES} defaultValue={task?.priority ?? 'medium'} />
      </Field>
      <div className="sm:col-span-2">
        <Field label="Notes">
          <Textarea name="notes" defaultValue={task?.notes ?? ''} placeholder="Anything they need to know" />
        </Field>
      </div>
      <div className="sm:col-span-2">
        <Submit className={`${BUTTON_PRIMARY} w-full sm:w-auto`}>{task ? 'Save' : 'Add task'}</Submit>
      </div>
    </ActionForm>
  )
}
