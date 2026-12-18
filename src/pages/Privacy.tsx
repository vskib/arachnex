import { Link } from 'react-router'
import { Contact, Law, LegalPage, type LegalSection } from '@/legal/LegalPage'
import { OPERATOR } from '@/legal/laws'

/** Describes what the app really does. When the schema, hosts or retention change, change this too. */
const SECTIONS: LegalSection[] = [
  {
    id: 'who',
    title: 'Who is responsible',
    body: (
      <p>
        {OPERATOR.name ?? 'The people who run ARACHNEX'} (“we”) decide how your information is used here. That makes us the
        “personal information controller” under section 3(h) of the <Law id="privacy" short />. For anything about your
        information, write to <Contact />.
      </p>
    ),
  },
  {
    id: 'what',
    title: 'What we keep',
    body: (
      <table>
        <thead>
          <tr>
            <th scope="col">Information</th>
            <th scope="col">Why</th>
            <th scope="col">How long</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">Email and password</th>
            <td>To sign you in and send account emails. The password is stored only in scrambled (hashed) form.</td>
            <td>Until you delete your account</td>
          </tr>
          <tr>
            <th scope="row">Name, username, photo, border</th>
            <td>So your circles know who you are</td>
            <td>Until you change them or delete your account</td>
          </tr>
          <tr>
            <th scope="row">Location, with its accuracy, speed, direction and time</th>
            <td>To show you on the map of the circles you share with</td>
            <td>
              Only the latest one, replaced by the next. Hidden from everyone 24 hours after your last update. Erased when
              you stop sharing, leave the circle or delete your account.
            </td>
          </tr>
          <tr>
            <th scope="row">Your phone’s battery level and whether it’s charging, if your browser or app reports it</th>
            <td>So your circles can tell a flat battery from something worse when your location stops updating</td>
            <td>Sent with your location. Seen by the same people, hidden and erased at the same times.</td>
          </tr>
          <tr>
            <th scope="row">Places your circle saves: a name, a spot on the map, a size and who added it</th>
            <td>So the circle can be told when someone arrives</td>
            <td>Until someone removes the place or the circle is deleted</td>
          </tr>
          <tr>
            <th scope="row">A meet-up someone in your circle sets: a spot, a time, and who says they’re going or arrived</th>
            <td>So the circle can meet. If you say you’re going and share your location with the circle, you’re marked as arrived when you get there</td>
            <td>Hidden 3 hours after the meet-up time and then deleted, or deleted sooner if it’s cancelled</td>
          </tr>
          <tr>
            <th scope="row">Your arrival at or departure from a place, if you turn that on</th>
            <td>To tell your circle you got there, or left</td>
            <td>
              Only the latest one in each circle, replaced by the next. Hidden after 24 hours. Erased when you turn it off,
              pause or stop sharing, leave the circle or delete your account. It isn’t added to the circle’s activity.
            </td>
          </tr>
          <tr>
            <th scope="row">Circles, roles and sharing choices</th>
            <td>To decide who may see what</td>
            <td>Until the circle or your account is deleted</td>
          </tr>
          <tr>
            <th scope="row">Check-ins and circle activity</th>
            <td>So your circle can see what happened, such as who joined or checked in</td>
            <td>Until the circle or your account is deleted</td>
          </tr>
          <tr>
            <th scope="row">SOS alerts and who has read them</th>
            <td>To alert your circle</td>
            <td>The location in an alert is erased when the alert closes. The rest stays until the circle or account is deleted.</td>
          </tr>
          <tr>
            <th scope="row">Safety threads: when you’re due, where you’re headed if you say so, and who is checking on you</th>
            <td>
              So your circle knows to check on you if you’re late.
              A thread doesn’t hold your location. If you have it let go at a saved place, the locations you share with that
              circle are compared with the place, and the circle is told when you arrive.
            </td>
            <td>
              Until you let go, someone confirms you’re safe, or you leave the circle. What happened stays in the circle’s
              activity, like check-ins.
            </td>
          </tr>
          <tr>
            <th scope="row">Ride details, if you add them to a safety thread: a plate number and up to three photos</th>
            <td>
              So your circle knows what you got into if you don’t arrive. They can see them as soon as you add them. Photos
              may show other people, such as the driver. While your thread is late, you can add to them but not remove them.
            </td>
            <td>
              Until the thread ends. Your circle loses access at once, and the photo files are deleted the next time you
              open ARACHNEX.
            </td>
          </tr>
          <tr>
            <th scope="row">A safety thread PIN, if you set one</th>
            <td>So only you can let go of a safety thread once it’s late or has ride details on it. It’s stored scrambled (hashed), so it can’t be read back.</td>
            <td>Until you remove it or delete your account.</td>
          </tr>
          <tr>
            <th scope="row">A notification address for each device where you turn notifications on</th>
            <td>To tell you about an SOS, a late safety thread or an arrival while ARACHNEX is closed</td>
            <td>
              Until you turn them off on that device, sign out there, or delete your account. Messages waiting to be sent are
              deleted once sent, or within about an hour.
            </td>
          </tr>
          <tr>
            <th scope="row">Invitations</th>
            <td>To let the right people in. We keep a fingerprint of each link and code, not the link or code itself.</td>
            <td>Until the circle or the account that made them is deleted</td>
          </tr>
        </tbody>
      </table>
    ),
  },
  {
    id: 'location',
    title: 'Your location',
    body: (
      <>
        <p>
          Sharing is off until you turn it on, and you choose for each circle. Joining a circle never turns it on. Your
          phone or browser asks for permission too.
        </p>
        <ul>
          <li>
            <strong>Pause</strong> hides you from the circle straight away. Your last location is kept, but no member can see
            it.
          </li>
          <li>
            <strong>Stop</strong> erases your location from that circle.
          </li>
          <li>
            <strong>An SOS</strong> includes your location only if you’re already sharing with that circle.
          </li>
        </ul>
        <p>
          <strong>Arrivals</strong> are a separate choice, also off until you turn it on for a circle. While it’s on, we
          compare each location you send with the circle’s saved places, and tell the circle when you arrive at or leave one.
        </p>
        <p>We don’t keep a history of where you’ve been.</p>
      </>
    ),
  },
  {
    id: 'lawful',
    title: 'Why the law allows it',
    body: (
      <>
        <p>
          Under section 12 of the <Law id="privacy" short />, we use your location because you consent to it, and the rest because
          it’s needed for the service you signed up for. We also use what’s needed to keep accounts safe, which is a
          legitimate interest, and to follow the law.
        </p>
        <p>
          You can withdraw consent for your location at any time by pausing or stopping. It’s as easy as turning it on. We
          collect only what each feature needs, as section 11 requires.
        </p>
      </>
    ),
  },
  {
    id: 'sharing',
    title: 'Who else sees it',
    body: (
      <>
        <p>
          <strong>In the Android app</strong> you can also turn on sharing while the app isn’t on screen. It’s off unless you
          turn it on, Android shows a notification the whole time it runs, and it stops when you pause sharing, sign out or
          swipe the app away.
        </p>
        <p>
          <strong>Your circles</strong> see your name, username, photo and activity, and, while you share it, your location and your phone’s battery level.
          There’s no public directory: nobody outside your circles can look you up.
        </p>
        <p>
          <strong>Profile photos</strong> have long, random web addresses. Anyone who is given the address can open the photo. Ride photos are private: your circle opens them with links that expire after an hour.
        </p>
        <p>These companies handle information so that ARACHNEX works:</p>
        <ul>
          <li>Supabase runs the database, sign-in, photo storage and account emails.</li>
          <li>Vercel delivers the app to your browser, and sees your IP address when it does.</li>
          <li>
            If the app crashes, Sentry receives a report: what failed, where in the app’s code, the page’s address and your
            type of browser or phone. It also sees your IP address when the report arrives. Before a report is sent, we remove
            email addresses, coordinates and invitation links from it, and leave out what you tapped or typed.
          </li>
          <li>
            OpenFreeMap delivers the map. It sees your IP address and which part of the map you’re looking at, but not your
            name or who is in your circle.
          </li>
          <li>
            If you tap <strong>Directions</strong>, a map website opens with the destination filled in. Searching for a place
            happens on your device, in a list of places from OpenStreetMap, and sends nothing to anyone.
          </li>
          <li>
            If you turn on notifications, the maker of your browser (Google, Apple, Mozilla or Microsoft) delivers them to
            your device. They’re encrypted: that company can tell that a message came from ARACHNEX and when, but can’t read
            it.
          </li>
          <li>
            In the Android app, Google delivers notifications through Firebase. Google can read these: they name the person,
            the circle and, for arrivals, the place, but never contain a map location.
          </li>
        </ul>
        <p>
          They may store information outside the Philippines. Under section 21 of the <Law id="privacy" short />, we stay
          responsible for it there.
        </p>
        <p>
          We don’t sell your information, show adverts or use advertising trackers. We hand information to the authorities
          only when the law requires it.
        </p>
      </>
    ),
  },
  {
    id: 'device',
    title: 'What stays on your device',
    body: (
      <p>
        Your browser’s storage holds your sign-in, any other accounts you added, the circle you last opened, an unfinished
        invitation and your notification choice. So the app still shows something without internet, it also holds a copy of
        your circles, their members, the last locations they shared with you and any meet-up, for up to 24 hours; anyone who
        can open the app on your unlocked device can see that copy. Signing out removes the account and that copy from the
        device, and stops its notifications there. There are no advertising or analytics cookies.
      </p>
    ),
  },
  {
    id: 'rights',
    title: 'Your rights',
    body: (
      <>
        <p>
          The <Law id="privacy" short /> gives you the right to:
        </p>
        <ul>
          <li>be told how your information is used, which is what this page is for (section 16(a) and (b));</li>
          <li>see the information we hold about you (section 16(c));</li>
          <li>have mistakes corrected (section 16(d)). You can change your name, username and photo under Profile;</li>
          <li>have it blocked or erased (section 16(e)). You can delete your account under Profile;</li>
          <li>be compensated for harm from inaccurate, unlawful or unauthorised use (section 16(f));</li>
          <li>have your lawful heirs use these rights after your death, or if you’re unable to (section 17);</li>
          <li>get a copy in a common electronic format (section 18).</li>
        </ul>
        <p>You can also object to a use of your information, or withdraw your consent. Write to us and we’ll answer.</p>
        <p>
          If we don’t settle it, you can complain to the National Privacy Commission through{' '}
          <a href="https://privacy.gov.ph">privacy.gov.ph</a>.
        </p>
      </>
    ),
  },
  {
    id: 'children',
    title: 'Children',
    body: (
      <p>
        If you’re under 18, a parent or guardian has to agree to this policy for you before you use ARACHNEX. Parents and
        guardians can ask us to show, correct or erase their child’s information. If we learn that a child joined without
        that permission, we’ll delete the account.
      </p>
    ),
  },
  {
    id: 'security',
    title: 'Keeping it safe',
    body: (
      <>
        <p>
          Connections are encrypted. The database itself checks, for every request, that the person asking is in the circle
          and that sharing is on. The people who run ARACHNEX can reach the database to keep it working, and may look at
          personal information only to fix a problem, answer your request or follow the law.
        </p>
        <p>
          No system is perfectly safe. If a breach puts you at real risk of serious harm, we’ll promptly tell you and the
          National Privacy Commission, as section 20(f) of the <Law id="privacy" short /> requires.
        </p>
      </>
    ),
  },
  {
    id: 'changes',
    title: 'Changes to this policy',
    body: (
      <p>
        If we change how we use your information, we’ll update this page and tell you in the app before it takes effect. If
        the change needs your consent, we’ll ask for it.
      </p>
    ),
  },
]

export default function Privacy() {
  return (
    <LegalPage
      title="Privacy policy"
      intro={
        <p>
          ARACHNEX shows your location to people you choose, so you should know exactly what happens to it. This policy
          follows the <Law id="privacy" /> of the Philippines. The rules for using the app are in the{' '}
          <Link to="/terms">user agreement</Link>.
        </p>
      }
      sections={SECTIONS}
    />
  )
}
