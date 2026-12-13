import { Link } from 'react-router'
import { Contact, Law, LegalPage, type LegalSection } from '@/legal/LegalPage'
import { OPERATOR } from '@/legal/laws'

const SECTIONS: LegalSection[] = [
  {
    id: 'agreeing',
    title: 'Agreeing to this',
    body: (
      <>
        <p>
          This is an agreement between you and {OPERATOR.name ?? 'the people who run ARACHNEX'} (“we”). You accept it by
          ticking the box when you create an account. Under sections 7 and 16 of the <Law id="ecommerce" />, an agreement
          made electronically is as valid as one on paper.
        </p>
        <p>If you don’t agree, please don’t create an account.</p>
      </>
    ),
  },
  {
    id: 'age',
    title: 'Who can use ARACHNEX',
    body: (
      <p>
        You can agree to this yourself if you’re 18 or older, the age of majority in the Philippines (<Law id="majority" />
        ). If you’re younger, your parent or guardian has to read this agreement and the privacy policy, agree to them for
        you, and know which circles you’re in.
      </p>
    ),
  },
  {
    id: 'consent',
    title: 'Only track people who agree',
    body: (
      <>
        <p>
          Each person decides for themselves, circle by circle, whether to share their location. Don’t take that choice
          away from anyone. You must not:
        </p>
        <ul>
          <li>turn on sharing on someone’s phone without their knowledge, or pressure them into it;</li>
          <li>sign in to someone else’s account, or make one in their name;</li>
          <li>force anyone to share a location, announce their arrivals, check in or tie a safety thread, or punish them for being late;</li>
          <li>use ARACHNEX to stalk, harass, threaten or control anyone;</li>
          <li>pass on a member’s location, photo or check-ins outside the circle without their permission.</li>
        </ul>
        <p>These can also be crimes in the Philippines:</p>
        <ul>
          <li>
            Stalking or following a woman or her child, by her husband, former husband, partner or ex, or someone she has a
            child with, is violence under section 5(h) of the <Law id="vawc" />.
          </li>
          <li>
            Cyberstalking is among the acts of gender-based online sexual harassment in section 12 of the{' '}
            <Law id="safeSpaces" />.
          </li>
          <li>
            Getting into an account without the right to is illegal access, and using someone’s identifying information
            without the right to can be identity theft, under sections 4(a)(1) and 4(b)(3) of the <Law id="cybercrime" />.
          </li>
          <li>
            Using someone’s personal information without a lawful reason can breach the <Law id="privacy" />.
          </li>
        </ul>
        <p>
          If someone is tracking you, stop sharing and leave the circle under My circle. That erases your location there.
          If you’re in danger, call 911.
        </p>
      </>
    ),
  },
  {
    id: 'emergencies',
    title: 'SOS and safety threads are not emergency services',
    body: (
      <>
        <p>
          <strong>
            An SOS goes only to people in your circle, through ARACHNEX. It doesn’t reach the police, an ambulance or the
            fire service. In an emergency, call 911 first.
          </strong>
        </p>
        <p>
          People see an SOS when they have ARACHNEX open, or as a notification if they turned those on. Notifications can be
          late or never arrive, for example when a phone is off, offline or saving battery.
        </p>
        <p>
          An SOS needs an internet connection. If it can’t be sent, the app tells you, and it won’t send it later by
          itself. Don’t rely on ARACHNEX as your only way to get help.
        </p>
        <p>
          A safety thread works the same way. When it snaps, your circle is told only through ARACHNEX. Nobody else is contacted, and we can’t promise that anyone will check on you.
        </p>
      </>
    ),
  },
  {
    id: 'accuracy',
    title: 'What the map can’t promise',
    body: (
      <p>
        Locations come from people’s phones and can be late, wrong or missing. Phones often stop updates when the app is
        closed or the screen is locked. Someone marked “last seen” may have moved since. ARACHNEX may also be unavailable at
        times.
      </p>
    ),
  },
  {
    id: 'account',
    title: 'Your account',
    body: (
      <ul>
        <li>Give an email address that’s yours, and keep your password to yourself.</li>
        <li>Anyone using a device where your account is saved can open it. Sign out on shared devices.</li>
        <li>Send invitation links and codes only to the people you mean to invite. Anyone holding one can join.</li>
        <li>Tell us if you think someone else has got into your account.</li>
      </ul>
    ),
  },
  {
    id: 'content',
    title: 'What you add',
    body: (
      <p>
        Your name, photo, check-ins and circle names stay yours. You let us store them and show them to your circles, and
        only for that. Don’t add anything illegal, or a photo you don’t have the right to use.
      </p>
    ),
  },
  {
    id: 'ending',
    title: 'Leaving, and being removed',
    body: (
      <>
        <p>
          You can stop any time: delete your account under Profile. Circles you own pass to another member, or are deleted
          if you’re the only one.
        </p>
        <p>
          We may suspend or close an account that breaks this agreement, above all section 3. Unless someone is at risk or
          the law says otherwise, we’ll tell you why, and you can answer.
        </p>
      </>
    ),
  },
  {
    id: 'liability',
    title: 'Responsibility',
    body: (
      <p>
        We provide ARACHNEX with reasonable care, but as it is, without promising it will always work. As far as the law
        allows, we aren’t responsible for harm that comes from relying on a late or wrong location, or on an SOS or a snapped thread nobody saw.
        Nothing here takes away rights that Philippine law gives you, or our responsibility for fraud, gross negligence or
        misuse of your personal information.
      </p>
    ),
  },
  {
    id: 'law',
    title: 'Governing law',
    body: (
      <p>
        The laws of the Republic of the Philippines apply. If we disagree, please write to us first so we can try to settle
        it. After that, either of us can go to the proper courts of the Philippines. You can complain to the National
        Privacy Commission about your personal information, as the privacy policy explains.
      </p>
    ),
  },
  {
    id: 'changes',
    title: 'Changes and contact',
    body: (
      <p>
        If we change this agreement in a way that matters, we’ll say so in the app before it takes effect, and ask you to
        agree again where the law requires it. Questions? Write to <Contact />.
      </p>
    ),
  },
]

export default function Terms() {
  return (
    <LegalPage
      title="User agreement"
      intro={
        <p>
          The rules for using ARACHNEX. The short version: share only your own location, only track people who agreed to it,
          and call 911 in an emergency. How we handle your information is in the <Link to="/privacy">privacy policy</Link>.
        </p>
      }
      sections={SECTIONS}
    />
  )
}
