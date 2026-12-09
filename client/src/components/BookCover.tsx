import "../styles/book.css";


export const covers = [
  {
    id: 0,
    name: "Enchanted Kingdom",
    position: "0% 0%",
    color: "#492016",
  },
  {
    id: 1,
    name: "Coastal Letters",
    position: "50% 0%",
    color: "#17394a",
  },
  {
    id: 2,
    name: "Summer Orchard",
    position: "100% 0%",
    color: "#374623",
  },
  {
    id: 3,
    name: "Midnight Garden",
    position: "0% 100%",
    color: "#fff2cc",
  },
  {
    id: 4,
    name: "Rosebound",
    position: "50% 100%",
    color: "#713b3d",
  },
  {
    id: 5,
    name: "The Forgotten Forest",
    position: "100% 100%",
    color: "#fff1ca",
  },
];


interface BookCoverProps {
  title: string;
  coverId: number;
  miniature?: boolean;
}


function BookCover({
  title,
  coverId,
  miniature = false,
}: BookCoverProps) {

  const cover = covers[coverId] ?? covers[0];

  const darkCover = cover.id === 3 || cover.id === 5;

  return (
    <div
      className={
        miniature
          ? "book-cover book-miniature"
          : "book-cover"
      }
      style={{
        backgroundPosition: cover.position,
        color: cover.color,
      }}
    >

      <div className="book-spine" />

      <div className="book-frame" />

      {!miniature && (
        <div
          className="book-title-area"
          style={{
            textShadow: darkCover
              ? "0 1px 5px #000000"
              : "0 1px 5px #fff4de",
          }}
        >

          <span className="book-ornament">✧</span>

          <h2 className="book-title">
            {title}
          </h2>

        </div>
      )}

    </div>
  );
}

export default BookCover;