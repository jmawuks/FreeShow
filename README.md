<p align='center'>
 <a href='https://freeshow.app/'>
  <img src='https://github.com/ChurchApps/FreeShow/assets/17619496/02ac9807-1f47-47fc-b895-b35f857c2b57' width=150 />
 </a>
</p>

<h1 align='center'>
  FreeShow
</h1>

<p align='center'>
  FreeShow is a free software with a user-friendly interface that offers powerful features for creating and editing slideshows. 
</p>

<p align='center'>
  <a href="https://github.com/ChurchApps/freeshow/releases"><img alt="Download" src="https://img.shields.io/github/downloads/ChurchApps/FreeShow/total?style=for-the-badge" /></a>
  &nbsp;
  <a href="https://github.com/ChurchApps/freeshow/blob/main/LICENSE"><img alt="Licence" src="https://img.shields.io/badge/licence-GPL-blue.svg?style=for-the-badge" /></a>
  &nbsp;
  <a href="https://github.com/ChurchApps/FreeShow/"><img alt="GitHub Stars" src="https://img.shields.io/github/stars/ChurchApps/FreeShow?style=for-the-badge" /></a>
</p>
<br />

## About this fork

This is [jmawuks'](https://github.com/jmawuks/FreeShow) version of [FreeShow by ChurchApps](https://github.com/ChurchApps/FreeShow). It is built on official version 1.6.9-beta.1 and adds the changes below. It's not made or supported by ChurchApps, so please check if a problem also happens in the official version before reporting it there.

### Faster slide changes

- New slides show right away, without waiting for the line update or restarting the transition.
- Outputs only get the shows that changed, instead of all open shows.
- A new background video no longer makes every output load all shows and projects again, which could freeze them for up to 0.9 seconds.
- Opening shows stays fast when many are open already.

Measured on a Ryzen 7 8845HS with 32 GB RAM, with 6 outputs and 100 songs of 40 slides that each have a background video:

|                                               | Official 1.6.8 | This fork |
| --------------------------------------------- | -------------- | --------- |
| Open all 100 songs                            | 102–109 s      | 6.5–8.7 s |
| Slide on the main output, one click a second  | 2.5–2.8 s      | 0.06 s    |

### Less memory

Reserved memory with two outputs, NDI and background videos. The physical memory in use fell less: about 0.2 GB with one slide live, and close to nothing after many song changes.

|                       | Official 1.6.8 | This fork |
| --------------------- | -------------- | --------- |
| First slide live      | 2.7 GB         | 2.1 GB    |
| After 14 song changes | 4.1 GB         | 3.6 GB    |
| After clearing all    | 3.0 GB         | 2.6 GB    |

### Interlinear Bible

OSIS and Zefania Bibles keep their Strong's numbers when imported. Ctrl+click a tagged word in the Scripture tab to see the original Greek or Hebrew word and its definition, present it, or make a show of it. The dialog previews the slide on each output and has templates to choose from. Copy one to make your own in the template editor, any template with a `{strongs_...}` value shows up in the dialog. Bibles imported before this have to be imported again.

A [KJV with Strong's numbers](bibles/README.md) is ready to import: [download KJV-Strongs.fsb](https://github.com/jmawuks/FreeShow/releases/latest/download/KJV-Strongs.fsb).

### Smart scripture by voice

With the smart (AI) features listening:

- **Describe a verse:** say for example "find that verse where God sits on the circle of the earth", and choose from up to three results.
- **Follow a reading:** the next verse shows by itself while a passage is read, or is only made ready if you prefer that.
- **Move around:** say "next verse", "go back" or "verse seven".
- **Look up a word:** say for example "take the meaning of Havilah" or "what is the Greek word for love" to show its Strong's definition. This needs the KJV with Strong's numbers.
- **Change translation:** say for example "read that in the NIV" to show the live verse in that translation. The Bible has to be in your library.

Verses that are named, read or clearly described show by themselves, and the operator chooses the rest. Each of these can be changed in the Smart settings.

### Updates

The app updates from the [releases of this fork](https://github.com/jmawuks/FreeShow/releases), currently for Windows only. It also looks at the official releases, and tells you once when there is a newer official version that this fork doesn't have yet.

To release a new version:

1. After merging a newer official version, set `OFFICIAL_VERSION` in `src/frontend/utils/versions.ts`.
2. Set the version in `package.json` (`1.6.9-fork.6`, `1.7.0-fork.1`, ...) and update `.github/fork-release-notes.md`.
3. Push a tag with that version, for example `v1.6.9-fork.6`. GitHub then builds the installer and publishes the release.

## Get Started Using FreeShow

[![](https://markdown-videos.vercel.app/youtube/9_1lUNcrU1w)](https://youtu.be/9_1lUNcrU1w)

## Preview

<div style="display: flex;gap: 10px;">
    <img style="width: 49%;" src="https://github.com/ChurchApps/FreeShow/assets/1447203/0e5e832d-9bb8-4c64-98cc-04f0ce3f966e">
    <img style="width: 49%;" src="https://github.com/ChurchApps/FreeShow/assets/1447203/c1d71b2f-d873-4125-9f04-339e234e55f9">
</div>
<div style="display: flex;gap: 10px;margin-top: 10px;">
    <img style="width: 49%;" src="https://github.com/ChurchApps/FreeShow/assets/1447203/39c344fd-5c22-4019-9cae-c6307364d580">
    <img style="width: 49%;" src="https://github.com/ChurchApps/FreeShow/assets/1447203/b1275bfc-e966-4813-962e-a7350ba6a84a">
</div>

## Short description

FreeShow is a free and open-source presentation program that makes it easy to show text on a big screen. It supports stage display, remote control, media, and many other advanced features. It is open-sourced meaning anyone can contribute.

FreeShow exists because the creator found that other similar programs were either expensive or complex to use. He wanted to create a program that is easy to use and affordable for everyone, from small churches to large venues. FreeShow is now used by people all over the world.

## Support Us

The only reason this program is free is because of the generous support from users. If you want to support us to keep this free, please head over to [ChurchApps](https://churchapps.org/partner) or [sponsor us on GitHub](https://github.com/sponsors/ChurchApps/). Thank you so much!

## Join the Community

We have a great community for end-users on [Facebook](https://www.facebook.com/groups/freeshowapp). It's a good way to ask questions, get tips and follow new updates. Come join us!

## Report an issue or request a feature

If you notice a bug, or need a feature. Please create an [issue on GitHub](https://github.com/ChurchApps/freeshow/issues).

## Give feedback

Feedback is welcome! Please [open a discussion here](https://github.com/orgs/ChurchApps/discussions/categories/freeshow) or send a mail to [dev@freeshow.app](mailto:dev@freeshow.app).

## Help translate

Head over to [FreeShow on Transifex](https://app.transifex.com/nettbiter/freeshow/) to request a language.

## Help the development

You are welcome to contribute to the code!

1. Clone the code in this repo
2. Install [Node.js](https://nodejs.org/en/download/)
3. Install [Python 3.12](https://www.python.org/downloads/), and the [`setuptools`](https://pypi.org/project/setuptools/) package
4. On Windows, download [Visual Studio](https://visualstudio.microsoft.com/downloads/) and install "Desktop development with C++", also select the "Windows 10 SDK"
5. On Debian/Ubuntu, install the native build dependencies: `sudo apt-get install build-essential pkg-config libfontconfig1-dev libudev-dev libusb-1.0-0-dev`
6. In the terminal, run: `npm install`
7. To start the app, run: `npm start`

## Join us on Slack

If you would like to get involved contributing in any way, head over to our [Slack Channel](https://join.slack.com/t/livechurchsolutions/shared_invite/zt-i88etpo5-ZZhYsQwQLVclW12DKtVflg) and introduce yourself. We'd love to hear from you.
