# Carpool Organizer

A simple web application for organizing carpools and managing driver/passenger assignments.

## Features

- **Quick Add Form**: Inline form to rapidly add people with driver/capacity settings
- **People Management**: Add, edit, and manage people in your carpool
- **Driver/Passenger Roles**: Mark people as drivers with vehicle capacity (1-8 passengers)
- **Smart Suggestions**: Remembers people from past trips for quick re-adding (right-click or long-press to remove)
- **Auto-Assignment**: Automatically assign passengers to available drivers
- **Drag & Drop**: Manually reorganize assignments by dragging people between cars
- **Contextual FAB**: Smart action button that adapts to current tab
  - People tab: "Make Car Group" → navigates to car assignments
  - Car Group tab: "Add Person" → opens add person dialog
- **Local Storage**: All data saved locally in your browser
- **Responsive Design**: Works on desktop and mobile devices with touch support

## Getting Started

Simply open `index.html` in your web browser - no installation required!

### Usage

1. **Add People**: Use the inline form at the top of the People tab to quickly add people
2. **Set Drivers**: Toggle "Driver" switch and set passenger capacity with the + / - controls
3. **View Summary**: See total people, drivers/cars, and available seats in the summary bar
4. **Assign Cars**: Click "Make Car Group" FAB or tab to see auto-assigned cars
5. **Manual Adjustments**: Drag people between cars or use the "Auto-Assign" button
6. **Save Progress**: Everything is automatically saved to your browser's local storage

### Interface

- **People Tab**: Add people, manage driver status, see suggestions from past trips
- **Car Group Tab**: View auto-assigned cars, manually adjust assignments, add/remove cars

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
