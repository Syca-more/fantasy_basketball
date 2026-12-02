// FIREBASE SETTINGS FOR THE SHARED LEADERBOARD
//
// While the line below says "null", scores are saved in each visitor's own
// browser only. To switch on the shared online leaderboard, replace the word
// null with the settings Firebase gives you, so it looks like this:
//
// window.FIREBASE_CONFIG = {
//   apiKey: "AIza...",
//   authDomain: "your-project.firebaseapp.com",
//   projectId: "your-project",
//   storageBucket: "your-project.firebasestorage.app",
//   messagingSenderId: "1234567890",
//   appId: "1:1234567890:web:abcdef123456"
// };
//
// (These values are meant to be public. The Firestore security rules are what
// protect your data.)

window.FIREBASE_CONFIG = null;
