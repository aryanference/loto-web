import 'package:flutter/material.dart';

class SensorCard extends StatelessWidget {
  final String title;
  final String value;
  final String type;
  final bool isAlert;

  const SensorCard({
    Key? key,
    required this.title,
    required this.value,
    required this.type,
    required this.isAlert,
  }) : super(key: key);

  Color _getColor() {
    if (isAlert) return const Color(0xFFE53935);
    if (type == 'temp' && double.tryParse(value.replaceAll('°C', '')) != null && double.parse(value.replaceAll('°C', '')) > 40) return const Color(0xFFFB8C00);
    return const Color(0xFF43A047);
  }

  IconData _getIcon() {
    switch(type) {
      case 'temp': return Icons.thermostat;
      case 'humidity': return Icons.water_drop;
      case 'gas': return Icons.air;
      case 'flame': return Icons.local_fire_department;
      default: return Icons.sensors;
    }
  }

  @override
  Widget build(BuildContext context) {
    final color = _getColor();

    return Card(
      elevation: isAlert ? 8 : 2,
      shape: RoundedRectangleBorder(
        side: BorderSide(color: isAlert ? color : Colors.transparent, width: 2),
        borderRadius: BorderRadius.circular(12),
      ),
      child: Padding(
        padding: const EdgeInsets.all(12.0),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(_getIcon(), color: color, size: 20),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    title,
                    style: TextStyle(color: Colors.grey[400], fontSize: 13),
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
              ],
            ),
            const Spacer(),
            Text(
              value,
              style: TextStyle(
                fontSize: 22,
                fontWeight: FontWeight.bold,
                color: isAlert ? color : Colors.white,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
