import { Button, EmptyState } from '@mrmeg/web-ui'

import { Example } from '../Example'

export default function EmptyStateDemo() {
  return (
    <>
      <Example title="Nothing yet" description="A sentence-case title with no period, and a description that says what happens next." layout="column">
        <EmptyState icon="inbox" title="No messages" description="New messages will appear here." />
      </Example>

      <Example title="With a way forward" layout="column">
        <EmptyState
          title="No projects yet"
          description="Create a project to start tracking work."
          action={<Button size="sm">New project</Button>}
        />
      </Example>

      <Example title="An error with a way out" description="tone=&quot;error&quot; is announced as an alert. The icon tells this state apart from an empty one." layout="column">
        <EmptyState
          tone="error"
          icon="cloud-off"
          title="Couldn't load messages"
          description="Check your connection, then try again."
          action={<Button preset="outline" size="sm">Try again</Button>}
        />
      </Example>

      <Example title="No results" description="Without an icon when the text already tells the states apart." layout="column">
        <EmptyState
          title="No matches"
          description="Try a different search, or clear the filters."
          action={(
            <>
              <Button preset="outline" size="sm">Clear filters</Button>
              <Button preset="ghost" size="sm">Search again</Button>
            </>
          )}
        />
      </Example>
    </>
  )
}
