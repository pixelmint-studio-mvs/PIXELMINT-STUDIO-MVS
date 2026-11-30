import courses from '../src/config/society-courses.json' with { type: 'json' };
import lessons from './lessons.json' with { type: 'json' };

// Original local assessment. Hosted intakes can supply a separate private bank.
const items = [
  ['A poster must be understood from across a room. What should you test first?', 'Whether the headline reads at viewing distance', 'The number of layers in the file', 'The resolution of the author portrait'],
  ['A visitor keeps missing the main action on a page. Which change would you test?', 'Give the primary action a clear label and visual emphasis', 'Make every link equally bright', 'Move the action into the footer'],
  ['Which export keeps a geometric logo sharp at different sizes?', 'SVG', 'A small JPEG', 'A screenshot of the canvas'],
  ['A photo is stretched after resizing. Which setting preserves its proportions?', 'Lock the aspect ratio', 'Increase saturation', 'Remove the crop marks'],
  ['Which change makes a dense paragraph easier to scan?', 'Split it into short sections with descriptive headings', 'Set every word in bold', 'Centre every line'],
  ['A printed poster needs artwork to reach the trimmed edge. What should the designer include?', 'Bleed beyond the trim line', 'An extra internal margin only', 'A lower image resolution'],
  ['Which pairing gives a campaign a consistent identity across different formats?', 'A shared type scale and colour palette', 'Different logos on each format', 'Identical pixel dimensions for every placement'],
  ['A layout uses red alone to flag an error. What should you add?', 'A text explanation attached to the field', 'More red saturation', 'A faster blinking border'],
  ['Which description works best as alt text for an informative photo?', 'A concise description of what the image communicates here', 'The camera model and lens number', 'The image file extension'],
  ['Several buttons need the same design and many screens use them. What should you create?', 'A reusable component', 'A separate flattened image for every screen', 'A duplicate file for every button'],
  ['Which design token is most useful when switching an interface between light and dark themes?', 'A semantic colour such as text-primary', 'The author name', 'The number of frames'],
  ['How would you test whether a prototype booking flow is understandable?', 'Ask someone to complete a booking and observe where they pause', 'Count how many colours appear', 'Only ask whether the screens look attractive'],
  ['What should happen to the keyboard focus after closing a dialog?', 'Return to the control that opened it when available', 'Always go to the browser address bar', 'Become invisible until the next click'],
  ['A label wraps on a narrow screen. Which design decision handles the change?', 'Let the container grow with its content', 'Fix the text to one line and clip it', 'Hide the label on all phones'],
  ['What is the purpose of a wireframe?', 'Explore structure and user flow before polishing details', 'Approve the final colour profile for print', 'Replace usability testing'],
  ['A design-system component changes. What helps developers apply the change correctly?', 'Document its states, spacing and expected behaviour', 'Rename the screenshot only', 'Share the colour palette alone'],
  ['Two layouts compete for the same page. Which comparison is most informative?', 'Observe task completion for the same task in each', 'Count the layers in each source file', 'Choose the layout exported last'],
  ['Which brief gives an AI assistant a verifiable task?', 'Build a labelled form that shows a field error for an empty email', 'Make the website extraordinary', 'Use a lot of modern technology'],
  ['An assistant generates a code change. What is a sound next step?', 'Review the diff and test the intended behaviour', 'Accept the result because it compiled', 'Replace the test suite with screenshots'],
  ['A bug appears only after refreshing a form. Which test best covers it?', 'Save a value, reload the page and inspect the restored state', 'Open the homepage twice', 'Change the logo and rebuild'],
  ['Which habit makes a change easier to review?', 'Keep the change focused on one behaviour', 'Mix unrelated fixes into one large edit', 'Avoid describing the intended result'],
  ['A user submits a form twice by mistake. What should the site do?', 'Keep one record and show the existing confirmation', 'Publish two entries', 'Discard both entries silently'],
  ['What does responsive design address?', 'How content adapts to different available sizes', 'Only the maximum resolution of images', 'How quickly a developer replies'],
  ['What belongs in a project handoff?', 'Source assets, usage notes and known constraints', 'Only a cropped thumbnail', 'Unlabelled experimental files'],
  ['Which opening best explains a portfolio case study?', 'The client need, your role and the problem to solve', 'A list of every tool you own', 'An unrelated quotation'],
  ['A project was made by a team. How should you present it?', 'Credit collaborators and explain your contribution', 'Claim sole authorship', 'Remove the credits to simplify the page'],
  ['Which evidence supports a claim that a redesign improved a task?', 'Comparable task results before and after the change', 'A larger hero image', 'More screens in the prototype'],
  ['Which image sequence communicates a design decision?', 'Initial constraint, explored options, then the selected outcome', 'Three identical mockups', 'Screens in file-size order'],
  ['Which disclosure best explains AI assistance in a poster project?', 'Name the tool, its contribution and your own edits', 'State only that technology was involved', 'List every app installed on your computer'],
  ['You want to publish a photograph made by someone else. What should you establish first?', 'Permission or a licence covering the planned use', 'Whether you can remove its watermark', 'Whether the photo fits the palette'],
  ['A reviewer says the type hierarchy is unclear. What would you ask?', 'Which information did you read first and what did you expect next?', 'Which software should I uninstall?', 'Do you prefer every headline to be larger?'],
  ['What makes a portfolio contact link easier to use?', 'A descriptive label that explains the destination', 'Hiding it behind a decorative icon without a label', 'Using the smallest text on the page']
];
const questions = items.map(([prompt, right, ...others], index) => {
  const choices = [...others];
  const correct = (index * 7 + Math.floor(index / 3)) % (others.length + 1);
  choices.splice(correct, 0, right);
  return { id: 'design-' + (index + 1), prompt, choices, correct };
});
const themes = [
  ['Education', 'Explain how a prism separates light to a class seeing one for the first time.'],
  ['Future Cities', 'Introduce a neighbourhood transit stop designed to stay cool on hot afternoons.'],
  ['Technology', 'Make the journey of a voice message visible from recording to playback.'],
  ['Environment', 'Show how a mangrove nursery protects the shoreline as it grows.'],
  ['Business', 'Introduce a neighbourhood repair shop using one repaired object as the hero.'],
  ['Travel', 'Make a night train route legible through the changes in landscape along its journey.'],
  ['Culture', 'Trace a woven pattern from its first thread to a finished piece, crediting the maker.'],
  ['Sports', 'Capture the quiet preparation before a relay handover in a single frame.'],
  ['Future of Work', 'Show a maker and a machine contributing different skills to one finished object.'],
  ['Social Impact', 'Invite first-time volunteers to a neighbourhood book exchange.']
];
const directions = [
  'Build a two-colour typographic poster with one dominant word.',
  'Design a photographic diptych in which the two images explain a change.',
  'Make a cut-paper composition with one continuous line guiding the eye.',
  'Design a diagram-led poster whose main idea works from two metres away.',
  'Use a single object at three scales to tell the story without a paragraph of copy.',
  'Build a three-frame sequence above a caption of no more than twelve words.'
];
export const localProgrammes = {
  society: courses.map(course => ({
    id: 'alpha-' + course.id, courseId: course.id, name: course.name, open: true,
    examOnRegistration: true, exam: {title: 'Society entrance assessment', minutes: 15, count: 30, questions},
    modules: course.topics, lessons: Object.fromEntries(course.topics.map((topic,i)=>[topic,lessons[course.id][i]])), capstone: course.task,
    assignments: ['Write a one-paragraph brief for your capstone, naming the intended audience and one success criterion.',
      'Develop two approaches. Record a change you made after a critique and explain why you made it.'],
    announcements: ['Save your project links in the student portal for the studio review.']
  })),
  arena: [{id: 'arena-poster-lab', name: 'PixelMint Creative Arena · Poster Lab', open: true,
    starts: '2026-11-01T00:00:00.000Z',
    ends: '2027-03-31T18:29:59.000Z',
    briefs: themes.flatMap(([theme, premise], i) => directions.map((direction, j) => ({
      id: 'lab-' + (i + 1) + '-' + (j + 1), theme, prompt: premise + ' ' + direction +
        ' Craft one 100% human-created original poster and list the design tools and licensed assets used (no generative AI).'
    })))
  }]
};
