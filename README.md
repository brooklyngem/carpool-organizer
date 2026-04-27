# Carpool Organizer

A simple web application for organizing carpools and managing driver/passenger assignments.

## Features

- **People Management**: Add, edit, and manage people in your carpool
- **Driver/Passenger Roles**: Mark people as drivers with vehicle capacity
- **Smart Suggestions**: Remembers people from past trips for quick re-adding
- **Auto-Assignment**: Automatically assign passengers to available drivers
- **Drag & Drop**: Manually reorganize assignments by dragging people between cars
- **Local Storage**: All data saved locally in your browser
- **Responsive Design**: Works on desktop and mobile devices

## Getting Started

Simply open `index.html` in your web browser - no installation required!

### Usage

1. **Add People**: Click "Add person" to add people to your trip
2. **Set Drivers**: Mark drivers and set their vehicle capacity
3. **Assign Cars**: Go to "Car Group" tab to see auto-assigned cars or manually adjust
4. **Save Progress**: Everything is automatically saved to your browser's local storage

## Project Structure

```
carpool-organizer/
├── index.html      # Main HTML file
├── styles.css      # CSS styling
├── app.js          # JavaScript application logic
└── README.md       # This file
```

## Technologies Used

- HTML5
- CSS3 with Material Design 3 tokens
- Vanilla JavaScript (no frameworks)
- Local Storage API for data persistence

## Browser Support

Works in all modern browsers that support:
- CSS Grid and Flexbox
- Local Storage API
- ES6 JavaScript features

## License

This project is open source and available under the [MIT License](LICENSE).
