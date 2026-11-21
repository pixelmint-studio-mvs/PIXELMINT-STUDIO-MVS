import { Intro, Button } from '@/components/Studio';
export default function NotFound() {
  return <Intro label="404 / Page unavailable" title="Lost in the pixels?" body="This address doesn’t point to a published page.">
    <Button href="/">Back to the studio</Button>
  </Intro>;
}
